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

import type { Metric, Patient } from "../types";

type Props = {
    patients: Patient[];
    selectedPatientId: string;
    onSelectPatient: (id: string) => void;
};

const metricConfig = {
    mood: {
        title: "Mood",
        description: "Mood",
        unit: "/10",
        min: 0,
        max: 10,
    },
    pain: {
        title: "Pain",
        description: "Pain",
        unit: "/10",
        min: 0,
        max: 10,
    },
    sleep: {
        title: "Sleep",
        description: "Sleep",
        unit: "hours",
        min: 0,
        max: 12,
    },
};

export default function PatientGraph({
    patients,
    selectedPatientId,
    onSelectPatient,
}: Props) {

    const [selectedMetric, setSelectedMetric] =
        useState<Metric>("mood");

    const patient = patients.find(
        (p) => p.id === selectedPatientId
    );

    if (!patient) {
        return <p>No patient data available.</p>;
    }

    const config = metricConfig[selectedMetric];

    const baseline = patient.baseline[selectedMetric];

    const recordedValues = patient.checkIns
        .map((checkIn) => checkIn[selectedMetric])
        .filter((value): value is number => value !== null);

    const latest =
        recordedValues.length > 0
            ? recordedValues[recordedValues.length - 1]
            : null;

    const difference =
        latest !== null && baseline !== null
            ? latest - baseline
            : null;

    const graphData = patient.checkIns.map((checkIn) => ({
        date: checkIn.date,
        actual: checkIn[selectedMetric],
        baseline: baseline,
    }));

    return (
        <div style={{ maxWidth: "900px", margin: "30px auto" }}>

            <h2>Patient Progression</h2>

            {/* PATIENT SELECTOR */}
            <label htmlFor="patient-select">
                Select patient:
            </label>

            <select
                id="patient-select"
                value={selectedPatientId}
                onChange={(e) =>
                    onSelectPatient(e.target.value)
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
            <div style={{
                display: "flex",
                gap: "10px",
                marginBottom: "20px",
                flexWrap: "wrap",
            }}>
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

                        <XAxis dataKey="date" />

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
                        {baseline !== null
                            ? `${baseline} ${config.unit}`
                            : "Unavailable"}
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
                            ? `${difference > 0 ? "+" : ""}${difference.toFixed(2)} ${config.unit}`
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
                <p>
                    {patient.alertReason || "No alert explanation available."}
                </p>
            </div>

            <p style={{
                fontSize: "12px",
                color: "#777",
                marginTop: "20px",
            }}>
                Hackathon prototype. Not a medical device. It gives no
                medical advice and uses made-up data only.
            </p>
        </div>
    );
}
