import importlib.util
import io
import os
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_module(name: str, rel_path: str):
    path = os.path.join(ROOT, rel_path)
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


gen = load_module("generar_coches", "scripts/generar-coches.py")


class TestContradictions(unittest.TestCase):
    def test_diesel_tech_with_petrol_is_contradictory(self):
        cases = [
            ("1.9TDI 90 cv manual", "g"),
            ("2.5TDI 163 cv automático", "g"),
            ("1.9 TDI 110 bhp manual", "g"),
            ("1.9 SDI 68 bhp manual", "g"),
            ("1.6 HDi 110 cv manual", "g"),
            ("BlueHDi 120 cv manual", "g"),
            ("1.5 dCi 90 cv manual", "g"),
            ("Mercedes 350 CDI 231 cv automático", "g"),
            ("1.7 CDTI 110 cv manual", "g"),
            ("1.7 DTI 75 cv manual", "g"),
            ("1.6 TDCi 95 cv manual", "g"),
            ("1.6 CRDi 115 cv manual", "g"),
            ("1.9 JTD 115 cv manual", "g"),
            ("2.0 D-4D 126 cv manual", "g"),
        ]
        for text, fuel in cases:
            with self.subTest(text=text, fuel=fuel):
                self.assertTrue(gen.is_contradictory_fuel(text, fuel))

    def test_petrol_tech_with_diesel_is_contradictory(self):
        cases = [
            ("1.4 TSI 125 cv manual", "d"),
            ("2.0 TFSI quattro 225 cv automático", "d"),
            ("1.6 THP 156 cv manual", "d"),
            ("1.6 VTi 120 cv manual", "d"),
            ("1.2 PureTech 110 cv manual", "d"),
            ("0.9 TCe 90 cv manual", "d"),
            ("1.0 MPI 75 cv manual", "d"),
        ]
        for text, fuel in cases:
            with self.subTest(text=text, fuel=fuel):
                self.assertTrue(gen.is_contradictory_fuel(text, fuel))

    def test_valid_combinations_are_not_contradictory(self):
        cases = [
            ("Mercedes 350 CDI 231 cv automático", "d"),
            ("1.9TDI 90 cv manual", "d"),
            ("1.7 D manual", "d"),
            ("1.6 HDi 110 cv manual", "d"),
            ("1.4 TSI 125 cv manual", "g"),
            ("1.2 PureTech 110 cv manual", "g"),
            ("1.0 MPI 75 cv manual", "g"),
            ("1.6 100 cv manual", "g"),
            ("1.5 Hybrid automático", "g"),
        ]
        for text, fuel in cases:
            with self.subTest(text=text, fuel=fuel):
                self.assertFalse(gen.is_contradictory_fuel(text, fuel))


class TestVcaMapping(unittest.TestCase):
    def test_brand_mapping(self):
        self.assertEqual(gen.map_brand("VAUXHALL", "Corsa"), "Opel")
        self.assertEqual(gen.map_brand("MG MOTORS UK", "MG HS"), "MG")
        self.assertEqual(gen.map_brand("MG ROVER GROUP LTD", "MG ZR"), "MG")
        self.assertEqual(gen.map_brand("MG ROVER GROUP LIMITED", "MG ZS"), "MG")
        self.assertEqual(gen.map_brand("VOLKSWAGEN C.V.", "Caddy"), "Volkswagen")
        self.assertEqual(gen.map_brand("CHRYSLER JEEP", "Jeep Cherokee (00 Model Year)"), "Jeep")
        self.assertEqual(gen.map_brand("CHRYSLER JEEP", "Compass MY23"), "Jeep")
        self.assertIsNone(gen.map_brand("CHRYSLER JEEP", "Chrysler Voyager (00 Model Year)"))
        self.assertEqual(gen.map_brand("SEAT", "CUPRA Formentor", year=2021), "Cupra")
        self.assertEqual(gen.map_brand("SEAT", "Cupra Leon Hatch", year=2022), "Cupra")
        self.assertEqual(gen.map_brand("SEAT", "Ibiza 3/5 Door", year=2000), "Seat")

    def test_fuel_and_plugin_filtering(self):
        self.assertEqual(gen.map_vca_fuel("Petrol"), "g")
        self.assertEqual(gen.map_vca_fuel("Petrol Electric"), "g")
        self.assertEqual(gen.map_vca_fuel("Petrol Hybrid"), "g")
        self.assertEqual(gen.map_vca_fuel("Pet Hybrid"), "g")
        self.assertEqual(gen.map_vca_fuel("Diesel"), "d")
        self.assertEqual(gen.map_vca_fuel("Diesel Electric"), "d")
        for excluded in [
            "Electricity",
            "Electricity / Petrol",
            "Electricity/Diesel",
            "LPG",
            "CNG",
            "Petrol / E85",
            "Petrol / LPG",
        ]:
            with self.subTest(fuel=excluded):
                self.assertIsNone(gen.map_vca_fuel(excluded))

        self.assertTrue(gen.is_vca_plugin("Plug-in Hybrid Electric Vehicle (PHEV)", None, None))
        self.assertTrue(gen.is_vca_plugin("Range Extended Electric Vehicle (REEV)", None, None))
        self.assertTrue(gen.is_vca_plugin("Battery Electric Vehicle (BEV)", None, None))
        self.assertTrue(gen.is_vca_plugin("", 50.0, None))
        self.assertTrue(gen.is_vca_plugin("", None, 150.0))
        self.assertFalse(gen.is_vca_plugin("Hybrid Electric Vehicle (HEV)", 0.0, 0.0))
        self.assertFalse(gen.is_vca_plugin("Internal Combustion Engine (ICE)", None, None))

    def test_gearbox_mapping(self):
        for raw in ["M5", "M6", "6MT", "5 speed manual", "6-speed iMT"]:
            with self.subTest(raw=raw):
                self.assertEqual(gen.map_vca_gearbox(raw), "manual")
        for raw in ["A4", "A8", "SAT5", "D7", "QM", "CVT", "AM", "S7", "7DCT", "E-CVT"]:
            with self.subTest(raw=raw):
                self.assertEqual(gen.map_vca_gearbox(raw), "automático")

    def test_power_ratio_2019_plus(self):
        self.assertEqual(gen.extract_vca_power_cv(107, 145), 145)
        self.assertEqual(gen.extract_vca_power_cv(145, 107), 145)
        self.assertIsNone(gen.extract_vca_power_cv(100, 100))
        self.assertIsNone(gen.extract_vca_power_cv(107, 200))
        self.assertIsNone(gen.extract_vca_power_cv(0, 145))
        self.assertIsNone(gen.extract_vca_power_cv(None, 145))

    def test_format_vca_motor_no_duplicate_power(self):
        m1 = gen.format_vca_motor("Seat", "Ibiza", "S 1.9 TDI 90 bhp", "manual", 90)
        self.assertIn("1.9 TDI", m1)
        self.assertIn("90 bhp", m1)
        self.assertNotIn("90 cv", m1)
        self.assertTrue(m1.endswith("manual"))

        m2 = gen.format_vca_motor("Opel", "Corsa", "1.7 D", "manual", None)
        self.assertEqual(m2, "1.7 D manual")

        m3 = gen.format_vca_motor("Seat", "Arona", "1.0 TSI", "manual", 115)
        self.assertEqual(m3, "1.0 TSI 115 cv manual")

    def test_format_vca_motor_standalone_power_and_hybrids(self):
        # Marcas generales: no añadir cv si ya hay potencia como número suelto
        standalone_cases = [
            ("Renault", "Clio", "Iconic TCe 90", "manual", 91),
            ("Peugeot", "308", "PureTech 130", "automático", 131),
            ("Citroën", "C4 SpaceTourer", "BlueHDi 160 S&S EAT8", "automático", 163),
            ("Renault", "Symbioz", "techno E-Tech full hybrid 145 ^MY25]", "automático", 94),
            ("Dacia", "Sandero", "Access SCe 65", "manual", 66),
            ("Cupra", "Formentor", "Formentor V1 TSI 150", "manual", 150),
            ("Alfa Romeo", "Junior", "IBRIDA 136", "automático", 136),
            ("Nissan", "Qashqai", "1.7 dCi 150 2WD", "manual", 150),
            ("Peugeot", "308", "Hybrid 140", "automático", 136),
        ]
        for brand, model, desc, gb, pcv in standalone_cases:
            with self.subTest(brand=brand, desc=desc):
                out = gen.format_vca_motor(brand, model, desc, gb, pcv)
                self.assertNotIn(" cv", out)

        # Híbridos HEV o combustible con Electric/Hybrid (no MHEV): no añadir cv
        self.assertTrue(gen.is_vca_hybrid_no_power("Hybrid Electric Vehicle (HEV)", "Petrol Electric"))
        self.assertTrue(gen.is_vca_hybrid_no_power("", "Petrol Hybrid"))
        self.assertTrue(gen.is_vca_hybrid_no_power("", "Diesel Electric"))
        self.assertFalse(gen.is_vca_hybrid_no_power("Mild Hybrid Electric Vehicle (MHEV)", "Petrol Electric"))
        self.assertFalse(gen.is_vca_hybrid_no_power("Mild Hybrid Electric Vehicle (MHEV)", "Diesel Electric"))
        self.assertFalse(gen.is_vca_hybrid_no_power("Internal Combustion Engine (ICE)", "Petrol"))

        # Mercedes/BMW/Audi/Volvo mantienen cv en ICE y MHEV (número comercial), pero no en HEV
        self.assertEqual(
            gen.format_vca_motor("Mercedes", "Clase A", "A 200", "automático", 163),
            "A 200 163 cv automático",
        )
        self.assertEqual(
            gen.format_vca_motor("BMW", "Serie 3", "320d", "automático", 190),
            "320d 190 cv automático",
        )
        self.assertEqual(
            gen.format_vca_motor("Audi", "A3", "35 TFSI", "automático", 150),
            "35 TFSI 150 cv automático",
        )
        self.assertEqual(
            gen.format_vca_motor("Volvo", "XC60", "D5", "automático", 235),
            "D5 235 cv automático",
        )
        self.assertEqual(
            gen.format_vca_motor(
                "Mercedes", "Clase A", "A 200", "automático", 163,
                powertrain="Hybrid Electric Vehicle (HEV)", raw_fuel="Petrol Electric",
            ),
            "A 200 automático",
        )
        self.assertEqual(
            gen.format_vca_motor(
                "BMW", "Serie 3", "320d", "automático", 190,
                powertrain="Mild Hybrid Electric Vehicle (MHEV)", raw_fuel="Diesel Electric",
            ),
            "320d 190 cv automático",
        )

    def test_format_vca_motor_cleans_codes_and_my(self):
        self.assertEqual(
            gen.format_vca_motor("Peugeot", "308", "PureTech 130 (VL) FPHNST-B11J01", "automático", 131),
            "PureTech 130 automático",
        )
        self.assertEqual(
            gen.format_vca_motor("Peugeot", "308", "PureTech 130 (VH) FPHNST-B11J01", "automático", 131),
            "PureTech 130 automático",
        )
        self.assertEqual(
            gen.format_vca_motor("Renault", "Clio", "Iconic TCe 90 MY21.5", "manual", 91),
            "Iconic TCe 90 manual",
        )
        self.assertEqual(
            gen.format_vca_motor("Renault", "Symbioz", "techno E-Tech full hybrid 145 ^MY25]", "automático", 94),
            "techno E-Tech full Hybrid 145 automático",
        )
        self.assertEqual(
            gen.format_vca_motor("Alfa Romeo", "Stelvio", "2.9 V6 520HP (VH only)", "automático", 520),
            "2.9 V6 520HP automático",
        )
        self.assertEqual(gen.extract_vca_vl_vh("PureTech 130 (VL) FPHNST-B11J01"), "VL")
        self.assertEqual(gen.extract_vca_vl_vh("PureTech 130 (VH) FPHNST-B11J01"), "VH")
        self.assertEqual(gen.extract_vca_vl_vh("2.9 V6 520HP (VH only)"), "")
        self.assertEqual(gen.extract_vca_vl_vh("1.0 TSI"), "")

    def test_clean_vca_model(self):
        self.assertEqual(gen.clean_vca_model("Opel", "Corsa, Model Year 2000")[0], "Corsa")
        self.assertEqual(gen.clean_vca_model("Seat", "Ibiza 3/5 Door")[0], "Ibiza")
        self.assertEqual(gen.clean_vca_model("Seat", "Arona MY2020")[0], "Arona")
        self.assertEqual(gen.clean_vca_model("Volkswagen", "All New T-Roc Hatchback")[0], "T-Roc")
        self.assertEqual(gen.clean_vca_model("BMW", "3 Series Saloon (from NOV 06)")[0], "Serie 3")
        self.assertEqual(gen.clean_vca_model("Mercedes", "A-Class Hatchback, Euro6, 2015")[0], "Clase A")
        self.assertEqual(gen.clean_vca_model("Ford", "Fiesta Pre 2016¾ (all versions and trim levels)")[0], "Fiesta")

    def test_clean_vca_model_fixes_and_discards(self):
        self.assertEqual(gen.clean_vca_model("Audi", "Audi Cabriolet & Convertible")[0], "Cabriolet")
        self.assertEqual(gen.clean_vca_model("Volkswagen", "Window Van")[0], "")
        self.assertEqual(
            gen.clean_vca_model("Volkswagen", "Transporter Window Van Short Wheelbase Low Roof")[0],
            "Transporter",
        )
        self.assertEqual(gen.clean_vca_model("Volkswagen", "Multi-Van")[0], "Multivan")
        self.assertEqual(gen.clean_vca_model("Renault", "X Mod Euro6, 2015")[0], "Scénic XMOD")
        self.assertEqual(gen.clean_vca_model("Renault", "Alpine, 2018")[0], "")
        self.assertEqual(gen.clean_vca_model("Nissan", "200SX - S14 Series")[0], "200SX")
        self.assertEqual(gen.clean_vca_model("Nissan", "Serena - C23 Series")[0], "Serena")
        self.assertEqual(gen.clean_vca_model("Nissan", "XTRAIL")[0], "X-Trail")
        self.assertEqual(gen.clean_vca_model("Land Rover", "Range Rover, 19MY")[0], "Range Rover")
        self.assertEqual(gen.clean_vca_model("Land Rover", "Range Rover Evoque 16MY")[0], "Range Rover Evoque")
        self.assertEqual(gen.clean_vca_model("Land Rover", "Range Rover Sport, 19MY")[0], "Range Rover Sport")
        self.assertEqual(gen.clean_vca_model("Land Rover", "Velar, 19MY")[0], "Range Rover Velar")
        self.assertEqual(gen.clean_vca_model("Land Rover", "E-PACE, 20MY")[0], "")
        self.assertEqual(gen.clean_vca_model("Hyundai", "Grenadier 23MY")[0], "")
        self.assertEqual(gen.clean_vca_model("Hyundai", "Atoz")[0], "Atos")
        self.assertEqual(gen.clean_vca_model("Hyundai", "i800")[0], "i800")
        self.assertEqual(gen.clean_vca_model("Mazda", "MX - 5")[0], "MX-5")
        self.assertEqual(gen.clean_vca_model("Mercedes", "CLE Coupe Model Year 2024")[0], "CLE")
        self.assertEqual(gen.clean_vca_model("Mitsubishi", "Space Wagon")[0], "Space Wagon")
        self.assertEqual(gen.clean_vca_model("Mitsubishi", "3000GT")[0], "3000GT")
        self.assertEqual(gen.clean_vca_model("Peugeot", "509 SW")[0], "")
        self.assertEqual(gen.clean_vca_model("Peugeot", "510 SW")[0], "")
        self.assertEqual(gen.clean_vca_model("Toyota", "Landcruiser")[0], "Land Cruiser")
        self.assertEqual(gen.clean_vca_model("Toyota", "GR Supra")[0], "Supra")
        self.assertEqual(gen.clean_vca_model("Fiat", "124 Spider, September 2016 Onwards")[0], "124 Spider")
        self.assertEqual(gen.clean_vca_model("Fiat", "Fiat 600 Hybrid MY24")[0], "600")
        self.assertEqual(gen.clean_vca_model("MG", "Rover 25")[0], "")
        self.assertEqual(gen.clean_vca_model("MG", "Rover 75 Saloon")[0], "")
        self.assertEqual(gen.clean_vca_model("MG", "CityRover")[0], "")
        self.assertEqual(gen.clean_vca_model("MG", "Streetwise")[0], "")
        self.assertEqual(gen.clean_vca_model("Volvo", "S/V40 Model Year 2001")[0], "")
        self.assertEqual(gen.clean_vca_model("Skoda", "Fun")[0], "")
        self.assertEqual(gen.clean_vca_model("Lexus", "All Models", raw_desc="IS200")[0], "IS")

    def test_consumption_split_threshold(self):
        rows_close = [
            ("1.0 TSI manual", "Hatchback", 5.8, 4.2),
            ("1.0 TSI manual", "Estate", 6.0, 4.4),
        ]
        res_close = gen.aggregate_vca_group(rows_close)
        self.assertEqual(len(res_close), 1)
        self.assertEqual(res_close[0][0], "1.0 TSI manual")

        rows_far = [
            ("1.0 TSI manual", "Hatchback", 5.8, 4.2),
            ("1.0 TSI manual", "Estate", 6.5, 4.8),
        ]
        res_far = gen.aggregate_vca_group(rows_far)
        self.assertEqual(len(res_far), 2)
        names = {r[0] for r in res_far}
        self.assertTrue(any("Hatchback" in n for n in names))
        self.assertTrue(any("Estate" in n for n in names))

    def test_vl_vh_pair_averages_even_above_threshold(self):
        rows_vl_vh = [
            ("PureTech 130 automático", "", 7.0, 5.5, "VL"),
            ("PureTech 130 automático", "", 8.0, 6.8, "VH"),
        ]
        res = gen.aggregate_vca_group(rows_vl_vh)
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0], ("PureTech 130 automático", 7.5, 6.2))

        # Si hay dos variantes distintas cada una con su par VL/VH que difieren >0.3, se separan tras promediar cada par
        rows_two_variants = [
            ("PureTech 130 automático", "Hatchback", 6.0, 4.4, "VL"),
            ("PureTech 130 automático", "Hatchback", 6.8, 5.0, "VH"),
            ("PureTech 130 automático", "Estate", 7.0, 5.2, "VL"),
            ("PureTech 130 automático", "Estate", 7.8, 5.8, "VH"),
        ]
        res2 = gen.aggregate_vca_group(rows_two_variants)
        self.assertEqual(len(res2), 2)
        by_name = {r[0]: (r[1], r[2]) for r in res2}
        self.assertEqual(by_name["PureTech 130 automático (Hatchback)"], (6.4, 4.7))
        self.assertEqual(by_name["PureTech 130 automático (Estate)"], (7.4, 5.5))

        # Solo VL sin VH con variantes >0.3 l sigue separándose por la regla de los 0.3 l
        rows_only_vl = [
            ("1.0 TSI manual", "Hatchback", 5.8, 4.2, "VL"),
            ("1.0 TSI manual", "Estate", 6.5, 4.8, "VL"),
        ]
        res3 = gen.aggregate_vca_group(rows_only_vl)
        self.assertEqual(len(res3), 2)


class TestDescargarVca(unittest.TestCase):
    def test_safe_extract_blocks_path_traversal(self):
        dl = load_module("descargar_vca", "scripts/descargar-vca.py")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("../evil.csv", "a,b\n1,2\n")
        buf.seek(0)
        with tempfile.TemporaryDirectory() as tmp:
            zpath = os.path.join(tmp, "bad.zip")
            with open(zpath, "wb") as fh:
                fh.write(buf.getvalue())
            dest = os.path.join(tmp, "out")
            os.makedirs(dest)
            with self.assertRaises(ValueError):
                dl.safe_extract_zip(zpath, dest)

    def test_extract_download_href(self):
        dl = load_module("descargar_vca", "scripts/descargar-vca.py")
        html = '<html><body><a href="/additional/files/fuel-consumption-data/july2000.zip">Download</a></body></html>'
        self.assertEqual(
            dl.extract_download_href(html),
            "/additional/files/fuel-consumption-data/july2000.zip",
        )

    def test_extract_download_hrefs_multi_part_and_filters(self):
        dl = load_module("descargar_vca", "scripts/descargar-vca.py")
        # july2000: DataPartA/B/C zip + vca_manual_text + duplicado
        html_2000 = """
        <html><body>
          <a href="/additional/files/fuel-consumption-data/vca_manual_text.zip">Manual</a>
          <a href="/additional/files/fuel-consumption-data/DataPartA.zip">Part A</a>
          <a href="/additional/files/fuel-consumption-data/DataPartB.zip">Part B</a>
          <a href="/additional/files/fuel-consumption-data/DataPartC.zip">Part C</a>
          <a href="/additional/files/fuel-consumption-data/DataPartA.zip">Part A dup</a>
        </body></html>
        """
        self.assertEqual(
            dl.extract_download_hrefs(html_2000),
            [
                "/additional/files/fuel-consumption-data/DataPartA.zip",
                "/additional/files/fuel-consumption-data/DataPartB.zip",
                "/additional/files/fuel-consumption-data/DataPartC.zip",
            ],
        )

        # aug2012: Euro-4/5/6 zip + PDF + Erratum
        html_2012 = """
        <html><body>
          <a href="/additional/files/fuel-consumption-data/Euro-4.zip">Euro 4</a>
          <a href="/additional/files/fuel-consumption-data/Euro-5.zip">Euro 5</a>
          <a href="/additional/files/fuel-consumption-data/Euro-6.zip">Euro 6</a>
          <a href="/additional/files/fuel-consumption-data/Erratum_2012.zip">Erratum</a>
          <a href="/additional/files/fuel-consumption-data/notes.pdf">PDF</a>
        </body></html>
        """
        self.assertEqual(
            dl.extract_download_hrefs(html_2012),
            [
                "/additional/files/fuel-consumption-data/Euro-4.zip",
                "/additional/files/fuel-consumption-data/Euro-5.zip",
                "/additional/files/fuel-consumption-data/Euro-6.zip",
            ],
        )

        # 2023: PDF + zip/csv
        html_2023 = """
        <html><body>
          <a href="/additional/files/fuel-consumption-data/guide2023.pdf">PDF</a>
          <a href="/additional/files/fuel-consumption-data/Latest_2023.csv">CSV</a>
        </body></html>
        """
        self.assertEqual(
            dl.extract_download_hrefs(html_2023),
            ["/additional/files/fuel-consumption-data/Latest_2023.csv"],
        )

    def test_default_editions_match_generator(self):
        dl = load_module("descargar_vca", "scripts/descargar-vca.py")
        expected = [
            "july2000",
            "aug2016",
            "aug2017",
            "sept2018",
            "2019",
            "2020",
            "2021",
            "2022",
            "2023",
            "2024",
            "2025",
            "2026",
        ]
        self.assertEqual(dl.EDITIONS, expected)

    def test_iter_vca_rows_reads_all_parts_in_edition(self):
        with tempfile.TemporaryDirectory() as tmp:
            ed_dir = os.path.join(tmp, "july2000")
            sub_dir = os.path.join(ed_dir, "part_b")
            os.makedirs(sub_dir)
            header = "Manufacturer,Model,Description,Transmission,Engine Capacity,Fuel Type,Metric Urban (Cold),Metric Extra-Urban\n"
            with open(os.path.join(ed_dir, "partA.csv"), "w", encoding="cp1252") as fh:
                fh.write(header)
                fh.write("SEAT,Ibiza 3/5 Door,1.9 TDI 90 bhp,M5,1896,Diesel,6.4,4.1\n")
            with open(os.path.join(sub_dir, "partB.CSV"), "w", encoding="cp1252") as fh:
                fh.write(header)
                fh.write("VAUXHALL,Corsa,1.7 D,M5,1686,Diesel,6.9,4.2\n")
            rows = list(gen.iter_vca_rows(tmp))
            self.assertEqual(len(rows), 2)
            brands = {r[1] for r in rows}
            self.assertEqual(brands, {"SEAT", "VAUXHALL"})


if __name__ == "__main__":
    unittest.main()
