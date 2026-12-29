import { useState } from "react";
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from "recharts";

// 1. Define the types of measurements
type Metric = "mood" | "pain" | "sleep";

type CheckIn = {
    day: string;
    mood: number | null;
    pain: number | null;
    sleep: number | null;
};

type Patient = {
    id: string;
    lastCheckIn: string;
    status: "Emergency" | "High" | "No alert" | "Incomplete";
    baseline: {
        mood: number;
        pain: number;
        sleep: number;
    };
    checkIns: CheckIn[];
    alertReason: string;
};

// 2. Temporary mock patient data
// Replace these values with real backend data later.
const patients: Patient[] = [
    {
        id: "P001",
        lastCheckIn: "Day 7",
        status: "High",
        baseline: {
            mood: 7,
            pain: 2,
            sleep: 8,
        },
        checkIns: [
            { day: "Day 1", mood: 8, pain: 2, sleep: 8 },
            { day: "Day 2", mood: 7, pain: 2, sleep: 8 },
            { day: "Day 3", mood: 7, pain: 3, sleep: 7 },
            { day: "Day 4", mood: 6, pain: 4, sleep: 7 },
            { day: "Day 5", mood: 5, pain: 5, sleep: 6 },
            { day: "Day 6", mood: 4, pain: 6, sleep: 5 },
            { day: "Day 7", mood: 3, pain: 7, sleep: 4 },
        ],
        alertReason:
            "Mood has declined from the patient's usual level. Pain has also increased.",
    },
    {
        id: "P002",
        lastCheckIn: "Day 7",
        status: "No alert",
        baseline: {
            mood: 7,
            pain: 2,
            sleep: 8,
        },
        checkIns: [
            { day: "Day 1", mood: 7, pain: 2, sleep: 8 },
            { day: "Day 2", mood: 7, pain: 2, sleep: 8 },
            { day: "Day 3", mood: 8, pain: 2, sleep: 7 },
            { day: "Day 4", mood: 7, pain: 3, sleep: 8 },
            { day: "Day 5", mood: 7, pain: 2, sleep: 8 },
            { day: "Day 6", mood: 6, pain: 2, sleep: 7 },
            { day: "Day 7", mood: 7, pain: 2, sleep: 8 },
        ],
        alertReason: "No alert was triggered.",
    },
];

// 3. Configuration for each graph
const metricConfig = {
    mood: {
        title: "Mood",
        unit: "/ 10",
        min: 0,
        max: 10,
        description: "Mood score",
    },
    pain: {
        title: "Pain",
        unit: "/ 10",
        min: 0,
        max: 10,
        description: "Pain score",
    },
    sleep: {
        title: "Sleep",
        unit: "hours",
        min: 0,
        max: 12,
        description: "Hours of sleep",
    },
};

export default function PatientGraph() {
    // 4. Track the selected patient and measurement
    const [selectedPatientId, setSelectedPatientId] =
        useState("P001");

    const [selectedMetric, setSelectedMetric] =
        useState<Metric>("mood");

    // 5. Find the selected patient
    const patient = patients.find(
        (p) => p.id === selectedPatientId
    )!;

    const config = metricConfig[selectedMetric];

    // 6. Get the baseline and latest recorded measurement
    const baseline = patient.baseline[selectedMetric];

    const recordedValues = patient.checkIns
        .map((checkIn) => checkIn[selectedMetric])
        .filter((value): value is number => value !== null);

    const latest =
        recordedValues.length > 0
            ? recordedValues[recordedValues.length - 1]
            : null;

    const difference =
        latest !== null ? latest - baseline : null;

    // 7. Prepare data for Recharts
    const graphData = patient.checkIns.map((checkIn) => ({
        day: checkIn.day,
        actual: checkIn[selectedMetric],
        baseline: baseline,
    }));

    return (
        <div style={{ maxWidth: "900px", margin: "30px auto" }}>

            {/* PATIENT SELECTOR */}
            <h2>Patient Progression</h2>

            <label htmlFor="patient-select">
                Select patient:
            </label>

            <select
                id="patient-select"
                value={selectedPatientId}
                onChange={(e) =>
                    setSelectedPatientId(e.target.value)
                }
                style={{
                    display: "block",
                    padding: "10px",
                    marginTop: "8px",
                    marginBottom: "20px",
                }}
            >
                {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                        {p.id}
                    </option>
                ))}
            </select>

            {/* PATIENT INFORMATION */}
            <div style={{ marginBottom: "25px" }}>
                <h3>{patient.id}</h3>
                <p>Last check-in: {patient.lastCheckIn}</p>
                <p>
                    Alert status: <strong>{patient.status}</strong>
                </p>
                <p>
                    Available check-ins: {patient.checkIns.length}
                </p>
            </div>

            {/* MEASUREMENT TABS */}
            <div style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
                {(["mood", "pain", "sleep"] as Metric[]).map(
                    (metric) => (
                        <button
                            key={metric}
                            onClick={() => setSelectedMetric(metric)}
                            style={{
                                padding: "10px 20px",
                                cursor: "pointer",
                                border: "1px solid #ccc",
                                borderRadius: "6px",
                                background:
                                    selectedMetric === metric
                                        ? "#2563eb"
                                        : "#ffffff",
                                color:
                                    selectedMetric === metric
                                        ? "#ffffff"
                                        : "#333333",
                            }}
                        >
                            {metricConfig[metric].title}
                        </button>
                    )
                )}
            </div>

            {/* GRAPH */}
            <h3>{config.title} Progression</h3>

            <div style={{ width: "100%", height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={graphData}>
                        <CartesianGrid strokeDasharray="3 3" />

                        <XAxis dataKey="day" />

                        <YAxis
                            domain={[config.min, config.max]}
                        />

                        <Tooltip />
                        <Legend />

                        <Line
                            type="monotone"
                            dataKey="actual"
                            name={config.description}
                            stroke="#2563eb"
                            strokeWidth={3}
                            connectNulls={false}
                        />

                        <Line
                            type="monotone"
                            dataKey="baseline"
                            name="Usual baseline"
                            stroke="#94a3b8"
                            strokeDasharray="5 5"
                            dot={false}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>

            {/* BASELINE COMPARISON */}
            <div style={{
                marginTop: "25px",
                padding: "20px",
                background: "#f1f5f9",
                borderRadius: "8px",
            }}>
                <h3>What changed?</h3>

                <p>
                    Usual level: <strong>
                        {baseline} {config.unit}
                    </strong>
                </p>

                <p>
                    Latest recorded level: <strong>
                        {latest !== null
                            ? `${latest} ${config.unit}`
                            : "No data"}
                    </strong>
                </p>

                <p>
                    Difference from baseline: <strong>
                        {difference !== null
                            ? `${difference > 0 ? "+" : ""}${difference} ${config.unit}`
                            : "Cannot calculate"}
                    </strong>
                </p>
            </div>

            {/* ALERT EXPLANATION */}
            <div style={{
                marginTop: "20px",
                padding: "20px",
                border: "1px solid #ddd",
                borderRadius: "8px",
            }}>
                <h3>Alert explanation</h3>
                <p>{patient.alertReason}</p>
            </div>

            <p style={{ fontSize: "12px", color: "#777", marginTop: "20px" }}>
                Hackathon prototype. Not a medical device. It gives no
                medical advice and uses made-up data only.
            </p>
        </div>
    );
}