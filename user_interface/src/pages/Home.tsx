
import { useState, useRef } from "react";
import type { ChangeEvent } from "react";
import PatientPriorityList from "../components/PatientPriorityList";
import PatientGraph from "../components/PatientGraph";
import type { Patient, ScanResponse } from "../types";
import { scanDatabase, generateSummary} from "../service/api";

import "../styles.css";
export default function Home() {
    const [file, setFile] = useState<File | null>(null);
    const [scanResult, setScanResult] = useState<ScanResponse | null>(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const [selectedPatientId, setSelectedPatientId] = useState("");

    const [resolvedPatientIds, setResolvedPatientIds] =
        useState<string[]>([]);

    const graphRef = useRef<HTMLDivElement>(null);
    const priorityListRef = useRef<HTMLDivElement>(null);

    const patients : Patient[] = scanResult?.patients ?? [];

    const activeAlerts = patients.filter(
        (p) =>(p.status === "Emergency" || p.status === "High")&& !resolvedPatientIds.includes(p.id)).length;
    const resolveCount = resolvedPatientIds.length;

    const incompleteCount = patients.filter( (p)=> p.status === "Incomplete").length;
    
    function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
        const selectedFile = e.target.files?.[0] ?? null;
        setFile(selectedFile);
        setError("");
    }

    async function handleScan() {
        if (!file) {
            setError("Please select an Excel file first.");
            return;
        }

        setLoading(true);
        setError("");

        try {
            const result = await scanDatabase(file);

            const patientsWithSummaries = await Promise.all(
                result.patients.map(async(patient)=> ({
                    ...patient,
                    summary: await AI_summary([patient.alertReason])
                }))
            )

            setScanResult(result);
            setSelectedPatientId(result.patients[0]?.id ?? "");
            setResolvedPatientIds([]);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Database scan failed."
            );
        } finally {
            setLoading(false);
        }
    }

    async function AI_summary(facts: string[], symptoms: string[] = []) {
    try {
        const summary = await generateSummary(facts, symptoms);
        return summary;
    } catch (error) {
        console.error("AI summary failed:", error);
        return "Summary unavailable.";
    }
}

    function handleSelectPatient(id: string) {
        setSelectedPatientId(id);

        setTimeout(() => {
            graphRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
            });
        }, 50);
    }

    function handleResolvePatient(id: string) {
        setResolvedPatientIds((previous) =>
            previous.includes(id)
                ? previous.filter((patientId) => patientId !== id)
                : [...previous, id]
        );
    }

    function handleResolveFromGraph() {
    if (!selectedPatientId) return;

    handleResolvePatient(selectedPatientId);

    priorityListRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
    });
}
const selectedPatient = patients.find((p)=>p.id === selectedPatientId);

const selectedPatientResolved = selectedPatientId !== "" && resolvedPatientIds.includes(selectedPatientId);


return (
    <main className="dashboard">
            {/* HEADER */}
            <header className="dashboard-header">
                <div>
                    <div className="brand">
                        <div className="brand-icon">M</div>
                        <span>Mindstride</span>
                    </div>
                    <p className="header-subtitle">
                        Healthcare Provider Dashboard
                    </p>
                </div>

                <div className="header-status">
                    <span className="status-dot" />
                    Provider Portal
                </div>
            </header>

            {/* PAGE INTRODUCTION */}
            <section className="page-intro">
                <div>
                    <p className="eyebrow">OVERVIEW</p>
                    <h1>Patient Monitoring</h1>
                    <p className="muted">
                        Monitor patient check-ins, identify alerts, and
                        review changes over time.
                    </p>
                </div>
            </section>

            {/* DATABASE UPLOAD */}
            <section className="scan-panel">
                <div className="scan-info">
                    <div className="section-icon">↥</div>
                    <div>
                        <h2>Scan Patient Database</h2>
                        <p className="muted">
                            Upload an Excel file to analyze patient check-ins.
                        </p>
                    </div>
                </div>

                <div className="upload-controls">
                    <label className="file-picker">
                        <input
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={handleFileChange}
                        />
                        <span>Choose Excel file</span>
                    </label>

                    <button
                        type="button"
                        className="primary-button"
                        onClick={handleScan}
                        disabled={!file || loading}
                    >
                        {loading ? "Scanning..." : "Scan Database"}
                    </button>
                </div>

                {file && (
                    <p className="file-name">
                        <span>Selected file:</span> {file.name}
                    </p>
                )}

                {error && (
                    <p className="error-message">{error}</p>
                )}
            </section>

            {/* DASHBOARD CONTENT */}
            {scanResult && (
                <>
                    <section className="stats-grid">
                        <div className="stat-card">
                            <p>Total Patients</p>
                            <h2>{patients.length}</h2>
                            <span>Patients scanned</span>
                        </div>

                        <div className="stat-card alert-stat">
                            <p>Active Alerts</p>
                            <h2>{activeAlerts}</h2>
                            <span>Emergency and high priority</span>
                        </div>

                        <div className="stat-card resolved-stat">
                            <p>Resolved</p>
                            <h2>{resolveCount}</h2>
                            <span>Marked as resolved</span>
                        </div>

                        <div className="stat-card incomplete-stat">
                            <p>Incomplete</p>
                            <h2>{incompleteCount}</h2>
                            <span>Incomplete check-ins</span>
                        </div>
                    </section>

                    <div className="scan-success">
                        <span className="success-dot" />
                        Successfully scanned {patients.length} patients
                    </div>

                    {/* PATIENT PRIORITIES */}
                    <div ref={priorityListRef} className="content-section">
                        <PatientPriorityList
                            patients={patients}
                            selectedPatientId={selectedPatientId}
                            onSelectPatient={handleSelectPatient}
                            resolvedPatientIds={resolvedPatientIds}
                            onResolvePatient={handleResolvePatient}
                        />
                    </div>

                    {/* PATIENT GRAPH */}
                    {selectedPatient && (
                        <section
                            ref={graphRef}
                            className="graph-panel"
                        >
                            <div className="graph-panel-header">
                                <div>
                                    <p className="eyebrow">PATIENT DETAILS</p>
                                    <h2>Patient Progression</h2>
                                    <p className="muted">
                                        Review check-in trends and changes for{" "}
                                        {selectedPatient.id}.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    className={
                                        selectedPatientResolved
                                            ? "secondary-button"
                                            : "resolve-button"
                                    }
                                    onClick={handleResolveFromGraph}
                                    disabled={
                                        selectedPatient.status === "No alert"
                                    }
                                >
                                    {selectedPatientResolved
                                        ? "Reopen Alert"
                                        : "Resolve Alert"}
                                </button>
                            </div>

                            <PatientGraph
                                patients={patients}
                                selectedPatientId={selectedPatientId}
                                onSelectPatient={setSelectedPatientId}
                            />
                        </section>
                    )}
                </>
            )}

            {!scanResult && (
                <section className="empty-state">
                    <div className="empty-icon">▤</div>
                    <h2>Your dashboard is ready</h2>
                    <p>
                        Upload a patient database and scan it to view
                        patient priorities and check-in trends.
                    </p>
                </section>
            )}

            {/* FOOTER */}
            <footer className="dashboard-footer">
                <p>
                    Hackathon prototype. Not a medical device. It gives no
                    medical advice and uses made-up data only.
                </p>
                <span>Mindstride · Provider Portal</span>
            </footer>
        </main>
    );
}