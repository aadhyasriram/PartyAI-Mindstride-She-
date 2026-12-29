import unittest

from excel_parser import (
    excel_bytes_to_sqlite,
    get_alert_decisions,
    get_baselines,
)


WORKBOOK = "Project 5 sample data.xlsx"


class DataAnalysisTests(unittest.TestCase):
    def setUp(self):
        with open(WORKBOOK, "rb") as workbook:
            self.conn = excel_bytes_to_sqlite(workbook.read())

    def tearDown(self):
        self.conn.close()

    def test_p001_baseline(self):
        baselines = get_baselines(self.conn)
        p001 = baselines[baselines["patient"] == "P001"].iloc[0]

        self.assertEqual(p001["usual_mood"], 3.67)
        self.assertEqual(p001["usual_pain"], 2.67)
        self.assertEqual(p001["usual_sleep"], 7.17)

    def test_expected_alerts(self):
        decisions = get_alert_decisions(self.conn)

        actual = {
            (decision.id, decision.alert_type.value)
            for decision in decisions
            if decision.should_alert
        }

        expected = {
            ("P003|2026-12-05", "pain"),
            ("P003|2026-12-06", "pain"),
            ("P005|2026-12-05", "mood"),
            ("P005|2026-12-05", "sleep"),
            ("P005|2026-12-06", "mood"),
            ("P007|2026-12-06", "pain"),
            ("P008|2026-12-06", "sleep"),
            ("P009|2026-12-04", "mood"),
            ("P010|2026-12-02", "emergency"),
        }

        self.assertEqual(actual, expected)

    def test_multiple_alert_types_on_one_checkin(self):
        decisions = get_alert_decisions(self.conn)

        types = {
            decision.alert_type.value
            for decision in decisions
            if decision.id == "P005|2026-12-05"
            and decision.should_alert
        }

        self.assertEqual(types, {"mood", "sleep"})

    def test_no_alert_uses_none(self):
        decisions = get_alert_decisions(self.conn)

        decision = next(
            decision
            for decision in decisions
            if decision.id == "P001|2026-12-04"
        )

        self.assertFalse(decision.should_alert)
        self.assertEqual(decision.alert_type.value, "none")

    def test_emergency_word(self):
        decisions = get_alert_decisions(self.conn)

        emergency = [
            decision
            for decision in decisions
            if decision.id == "P010|2026-12-02"
            and decision.alert_type.value == "emergency"
        ]

        self.assertEqual(len(emergency), 1)
        self.assertTrue(emergency[0].should_alert)

    def test_sleep_uses_completed_checkins(self):
        decisions = get_alert_decisions(self.conn)

        sleep_alert = any(
            decision.id == "P008|2026-12-06"
            and decision.alert_type.value == "sleep"
            and decision.should_alert
            for decision in decisions
        )

        self.assertTrue(sleep_alert)


if __name__ == "__main__":
    unittest.main()