import csv
import importlib.util
import json
import os
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_module(name: str, rel_path: str):
    path = os.path.join(ROOT, rel_path)
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


gen = load_module("generar_eea", "scripts/generar-eea.py")

CSV_HEADER = [
    "Unnamed: 0",
    "Country",
    "Constructor",
    "Veh_type",
    "Version",
    "Brand",
    "Veh_Model",
    "Veh_Category",
    "Kg_veh",
    "Test_mass",
    "CO2_wltp",
    "Wheelbase_mm",
    "Axle_width_steer_mm",
    "Axle_width_other_mm",
    "Energy",
    "Fuel_mode",
    "Engine_cm3",
    "Power_KW",
    "El_Consumpt_whkm",
    "Erwltp (g/km)",
    "year",
    "Fuel consumption",
    "Electric range (km)",
    "Eco-innovation program",
    "Em_on_target",
]


def make_csv_row(
    brand: str,
    veh_model: str,
    co2: float,
    energy: str,
    fuel_mode: str,
    cm3: float,
    kw: float,
    year: int,
    country: str = "ES",
) -> list:
    return [
        "1",
        country,
        brand,
        "T",
        "V",
        brand,
        veh_model,
        "M1",
        "1400.0",
        "1500.0",
        str(co2),
        "2600.0",
        "1550.0",
        "1550.0",
        energy,
        fuel_mode,
        str(cm3),
        str(kw),
        "0.0",
        "0.0",
        str(year),
        "0.0",
        "0.0",
        "0",
        "1",
    ]


BASE_MARCAS = {
    "BMW": {
        "Serie 3": [],
        "Serie 4": [],
        "X1": [],
    },
    "Mercedes": {
        "Clase A": [],
        "Clase V": [],
        "GLC": [],
    },
    "Audi": {
        "A3": [],
        "Q3": [],
        "RS 6": [],
    },
    "Opel": {
        "Corsa": [],
        "Mokka": [],
        "Crossland": [],
    },
    "Volkswagen": {
        "Golf": [
            ["1.5 TSI 150 cv manual", "g", 2019, 2019, 6.2, 4.5],
        ],
        "Golf Sportsvan": [],
        "T-Roc": [],
    },
    "Peugeot": {
        "208": [],
    },
    "Citroën": {
        "C3": [],
    },
}


class TestModelAndBrandMapping(unittest.TestCase):
    def setUp(self):
        self.index = gen.build_model_index(BASE_MARCAS)

    def test_brand_mapping_and_slugs(self):
        self.assertEqual(gen.map_brand("VOLKSWAGEN"), "Volkswagen")
        self.assertEqual(gen.map_brand("VOLKSWAGEN. VW"), "Volkswagen")
        self.assertEqual(gen.map_brand("VOLKSWAGEN, VW"), "Volkswagen")
        self.assertEqual(gen.map_brand("VAUXHALL"), "Opel")
        self.assertEqual(gen.map_brand("CITROEN"), "Citroën")
        self.assertEqual(gen.map_brand("MERCEDES-BENZ"), "Mercedes")
        self.assertIsNone(gen.map_brand("PORSCHE"))

        self.assertEqual(gen.brand_slug("Citroën"), "citroen")
        self.assertEqual(gen.brand_slug("Alfa Romeo"), "alfa-romeo")
        self.assertEqual(gen.brand_slug("Land Rover"), "land-rover")

    def test_bmw_mapping(self):
        self.assertEqual(gen.map_model("BMW", "320d xDrive", self.index), ("Serie 3", "320d xDrive"))
        self.assertEqual(gen.map_model("BMW", "320d", self.index), ("Serie 3", "320d"))
        self.assertEqual(gen.map_model("BMW", "M440i", self.index), ("Serie 4", "M440i"))
        self.assertEqual(gen.map_model("BMW", "M440i xDrive", self.index), ("Serie 4", "M440i xDrive"))
        self.assertEqual(gen.map_model("BMW", "X1 sDrive18d", self.index), ("X1", "sDrive18d"))

    def test_mercedes_mapping(self):
        self.assertEqual(gen.map_model("Mercedes", "A 180 D", self.index), ("Clase A", "180 d"))
        self.assertEqual(gen.map_model("Mercedes", "V-KLASSE", self.index), ("Clase V", ""))
        self.assertEqual(gen.map_model("Mercedes", "GLC 220 D 4MATIC", self.index), ("GLC", "220 d 4MATIC"))

    def test_audi_mapping(self):
        self.assertEqual(gen.map_model("Audi", "A3 SPORTBACK", self.index), ("A3", ""))
        self.assertEqual(gen.map_model("Audi", "Q3 SPORTBACK", self.index), ("Q3", ""))
        self.assertEqual(gen.map_model("Audi", "RS6 AVANT", self.index), ("RS 6", ""))

    def test_opel_glued_and_vw_longest_match(self):
        self.assertEqual(gen.map_model("Opel", "MOKKAX", self.index), ("Mokka", ""))
        self.assertEqual(gen.map_model("Opel", "CROSSLANDX", self.index), ("Crossland", ""))
        self.assertEqual(gen.map_model("Volkswagen", "T ROC", self.index), ("T-Roc", ""))
        self.assertEqual(gen.map_model("Volkswagen", "GOLF SPORTSVAN", self.index), ("Golf Sportsvan", ""))
        self.assertEqual(gen.map_model("Volkswagen", "GOLF", self.index), ("Golf", ""))

    def test_electric_names_never_mapped(self):
        self.assertEqual(gen.map_model("Opel", "CORSA-E", self.index), (None, ""))
        self.assertEqual(gen.map_model("Peugeot", "e-208", self.index), (None, ""))


class TestPipelineEndToEnd(unittest.TestCase):
    def test_synthetic_csv_pipeline(self):
        rows = []

        # 1. VW Golf 2019 (covered by BASE_MARCAS -> must be excluded!)
        for _ in range(40):
            rows.append(make_csv_row("VOLKSWAGEN", "GOLF", 125.0, "petrol", "M", 1498.0, 110.0, 2019))

        # 2. VW Golf 2020 & 2021 petrol conventional: 125.0 / 22.7 = 5.5 l/100km
        #    Include power values within 2 cv (110 kW -> 150 cv, 111 kW -> 151 cv) to test merging.
        for yr in (2020, 2021):
            for _ in range(25):
                rows.append(make_csv_row("VOLKSWAGEN", "GOLF", 125.0, "petrol", "M", 1498.0, 110.0, yr))
            for _ in range(10):
                rows.append(make_csv_row("VOLKSWAGEN. VW", "GOLF", 125.0, "petrol", "M", 1498.0, 111.0, yr))

        # 3. VW Golf 2021 petrol non-plug-in hybrid (Fuel_mode='H') -> kept with hibrido=1
        for _ in range(30):
            rows.append(make_csv_row("VOLKSWAGEN", "GOLF", 118.0, "petrol", "H", 1498.0, 110.0, 2021))

        # 4. Plug-in hybrid (Fuel_mode='P') and electric ('electric'/'E') and LPG -> excluded
        for _ in range(50):
            rows.append(make_csv_row("VOLKSWAGEN", "GOLF", 65.0, "petrol", "P", 1395.0, 110.0, 2021))
            rows.append(make_csv_row("VOLKSWAGEN", "GOLF", 65.0, "hybrid petrol", "P", 1395.0, 110.0, 2021))
            rows.append(make_csv_row("OPEL", "CORSA-E", 100.0, "petrol", "M", 1199.0, 74.0, 2021))
            rows.append(make_csv_row("OPEL", "CORSA", 120.0, "lpg", "B", 1199.0, 74.0, 2021))

        # 5. BMW 320d xDrive 2019 diesel: 131.0 / 26.2 = 5.0 l/100km (exact 30 registrations -> kept)
        for _ in range(30):
            rows.append(make_csv_row("BMW", "320d xDrive", 131.0, "diesel", "M", 1995.0, 140.0, 2019))

        # 6. Below minimum count (29 registrations) -> dropped
        for _ in range(29):
            rows.append(make_csv_row("AUDI", "A3 SPORTBACK", 130.0, "petrol", "M", 1498.0, 110.0, 2021))

        # 7. Outside year range (2018) and out-of-range CO2 (500) -> dropped
        for _ in range(40):
            rows.append(make_csv_row("OPEL", "MOKKAX", 130.0, "petrol", "M", 1199.0, 96.0, 2018))
            rows.append(make_csv_row("OPEL", "MOKKAX", 500.0, "petrol", "M", 1199.0, 96.0, 2021))

        # 8. Citroën C3 2022 to test accent slug (citroen.json)
        for _ in range(35):
            rows.append(make_csv_row("CITROEN", "C3", 122.0, "petrol", "M", 1199.0, 61.0, 2022))

        with tempfile.TemporaryDirectory() as tmp:
            csv_path = os.path.join(tmp, "eea.csv")
            coches_path = os.path.join(tmp, "coches.json")
            out_dir = os.path.join(tmp, "eea_out")

            with open(csv_path, "w", newline="", encoding="utf-8") as fh:
                w = csv.writer(fh)
                w.writerow(CSV_HEADER)
                w.writerows(rows)

            with open(coches_path, "w", encoding="utf-8") as fh:
                json.dump({"marcas": BASE_MARCAS}, fh)

            rc = gen.main(["generar-eea.py", csv_path, coches_path, out_dir])
            self.assertEqual(rc, 0)

            files = sorted(os.listdir(out_dir))
            self.assertEqual(files, ["bmw.json", "citroen.json", "indice.json", "volkswagen.json"])

            with open(os.path.join(out_dir, "indice.json"), encoding="utf-8") as fh:
                indice_text = fh.read()
                indice = json.loads(indice_text)
            # Compact JSON check (no spaces after ':' or ',')
            self.assertNotIn(": ", indice_text)
            self.assertNotIn(", ", indice_text)

            self.assertEqual(
                indice,
                {
                    "BMW": {"Serie 3": [2019]},
                    "Citroën": {"C3": [2022]},
                    "Volkswagen": {"Golf": [2020, 2021]},
                },
            )

            with open(os.path.join(out_dir, "volkswagen.json"), encoding="utf-8") as fh:
                vw = json.load(fh)
            # Golf 2019 must NOT be emitted; 2020-2021 conventional merged; 2021 hybrid separate; plug-in excluded
            self.assertEqual(
                vw["Golf"],
                [
                    ["1.5 150 cv", "g", 2020, 2021, 5.5, 0],
                    ["1.5 150 cv", "g", 2021, 2021, 5.2, 1],
                ],
            )

            with open(os.path.join(out_dir, "bmw.json"), encoding="utf-8") as fh:
                bmw = json.load(fh)
            self.assertEqual(
                bmw["Serie 3"],
                [
                    ["320d xDrive 2.0 190 cv", "d", 2019, 2019, 5.0, 0],
                ],
            )

            with open(os.path.join(out_dir, "citroen.json"), encoding="utf-8") as fh:
                cit = json.load(fh)
            self.assertEqual(
                cit["C3"],
                [
                    ["1.2 83 cv", "g", 2022, 2022, 5.4, 0],
                ],
            )


class EnchufableMalMarcado(unittest.TestCase):
    def test_motor_grande_con_co2_de_enchufable_no_entra(self):
        base = {"Audi": {"Q7": [["3.0 TDI", "d", 2016, 2018, 7.0, 6.0]], "A1": [["1.0", "g", 2016, 2018, 6.0, 4.5]]}}
        agg = {
            ("AUDI", "Q7", 2021, "g", 0, 3.0, 340): {62.0: 500},
            ("AUDI", "A1", 2021, "g", 0, 1.0, 95): {98.0: 500},
        }
        por_marca, _indice, _ = gen.process_aggregates(agg, base)
        self.assertNotIn("Q7", por_marca.get("Audi", {}))
        self.assertEqual(por_marca["Audi"]["A1"][0][4], 4.3)


class FicherosOficialesEea(unittest.TestCase):
    """Cuando vuelva la EEA: sus CSV (Mk, Cn, Ewltp, Ft, Fm, ec, ep, r) se suman al extracto."""

    def test_un_comando_con_extracto_y_fichero_oficial_de_2023(self):
        base = {"Audi": {"A1": [["1.0", "g", 2016, 2018, 6.0, 4.5]]}}
        with tempfile.TemporaryDirectory() as d:
            zen = os.path.join(d, "zenodo.csv")
            ofi = os.path.join(d, "eea2023.csv")
            coches = os.path.join(d, "coches.json")
            out = os.path.join(d, "eea")
            with open(zen, "w", newline="") as fh:
                w = csv.writer(fh)
                w.writerow(["Brand", "Veh_Model", "CO2_wltp", "Energy", "Fuel_mode", "Engine_cm3", "Power_KW", "year"])
                w.writerows([["AUDI", "A1", "113.5", "petrol", "M", "999", "81", "2022"]] * 40)
            with open(ofi, "w", newline="") as fh:
                w = csv.writer(fh)
                w.writerow(["Mk", "Cn", "Ewltp (g/km)", "Ft", "Fm", "ec (cm3)", "ep (KW)", "year", "r"])
                # r = matriculaciones que resume la fila
                w.writerow(["AUDI", "A1", "131", "DIESEL", "M", "1598", "85", "2023", "50"])
                w.writerow(["AUDI", "A1", "120", "PETROL/ELECTRIC", "P", "1395", "150", "2023", "500"])
            with open(coches, "w") as fh:
                json.dump({"marcas": base}, fh)
            self.assertEqual(gen.main(["generar-eea.py", zen, ofi, coches, out]), 0)
            with open(os.path.join(out, "indice.json")) as fh:
                self.assertEqual(json.load(fh), {"Audi": {"A1": [2022, 2023]}})
            with open(os.path.join(out, "audi.json")) as fh:
                filas = json.load(fh)["A1"]
            self.assertIn(["1.6 116 cv", "d", 2023, 2023, 5.0, 0], filas)


if __name__ == "__main__":
    unittest.main()
