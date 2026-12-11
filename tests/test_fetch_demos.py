import unittest

from scripts.fetch_demos import parse_csv, report_candidates


class ReportCandidatesTests(unittest.TestCase):
    def test_accepts_document_center_pdfs_and_csv_reports(self):
        html = """
        <a href="/DocumentCenter/View/32498/July-2026-Permit-Activity">
            July 2026 Permit Activity
        </a>
        <a href="/reports/BLDG-Issued-Permits-August-2026.csv">
            August 2026 Issued Permits
        </a>
        <a href="/documents/unrelated.pdf">City budget</a>
        """

        candidates = report_candidates("https://city.example/reports", html)

        self.assertEqual(
            [candidate["url"] for candidate in candidates],
            [
                "https://city.example/reports/BLDG-Issued-Permits-August-2026.csv",
                "https://city.example/DocumentCenter/View/32498/July-2026-Permit-Activity",
            ],
        )


class ParseCsvTests(unittest.TestCase):
    def test_extracts_demolition_permits_from_issued_permit_csv(self):
        report = (
            "Permit Number,Address,Permit Type,Permit Issue Date,Permit Description\n"
            "BLDG26-00123,123 Main St,Building,10/14/2026,Demolition of detached garage\n"
            "BLDG26-00124,125 Main St,Building,10/14/2026,Replace water heater\n"
        ).encode()

        permits = parse_csv(report, "Victorville", "https://city.example/report.csv")

        self.assertEqual(len(permits), 1)
        self.assertEqual(permits[0]["address"], "123 Main St")
        self.assertEqual(permits[0]["permit_number"], "BLDG26-00123")
        self.assertEqual(permits[0]["date"], "2026-10-14")


if __name__ == "__main__":
    unittest.main()
