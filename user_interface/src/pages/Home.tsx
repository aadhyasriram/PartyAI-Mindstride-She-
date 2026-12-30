
import { useState, useRef } from "react";
import type { ChangeEvent } from "react";
import PatientPriorityList from "../components/PatientPriorityList";
import PatientGraph from "../components/PatientGraph";
import type { Patient, ScanResponse } from "../types";

import {
    scanDatabase,
    generateSummary,
    resolveAlert,
    sendAlertEmails,
    getResolvedAlertIds
} from "../service/api";

import "../styles.css";


export default function Home() {
    const [file, setFile] = useState<File | null>(null);

    const [scanResult, setScanResult] =
        useState<ScanResponse | null>(null);

    const [loading, setLoading] = useState(false);

    const [error, setError] = useState("");

    const [summaries, setSummaries] =
        useState<Record<string, string>>({});

    const [selectedPatientId, setSelectedPatientId] =
        useState("");

    const [resolvedAlertIds, setResolvedAlertIds] =
        useState<string[]>([]);

    const graphRef = useRef<HTMLDivElement>(null);

    const priorityListRef = useRef<HTMLDivElement>(null);

    const patients: Patient[] = scanResult?.patients ?? [];

    const activeAlerts = patients.filter(
        p =>
            (p.status === "Emergency" || p.status === "High") &&
            (!p.alertId || !resolvedAlertIds.includes(p.alertId))
    ).length;

    const resolveCount = patients.filter(
        p =>
            p.alertId &&
            resolvedAlertIds.includes(p.alertId)
    ).length;

    const incompleteCount = patients.filter(
        p => p.status === "Incomplete"
    ).length;


    function handleFileChange(
        e: ChangeEvent<HTMLInputElement>
    ) {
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
        // 1. Scan the database first.
        const result = await scanDatabase(file);

        // 2. Display all patient results immediately.
        setScanResult(result);
        setSelectedPatientId(result.patients[0]?.id ?? "");

        // The main loading indicator can stop now.
        setLoading(false);

        // 3. Generate summaries and send emails simultaneously.
        const [emailResult, summaryResult] = await Promise.allSettled([
            sendAlertEmails(file),
            generateSummary(file),
        ]);

        // 4. Attach email alert IDs.
        if (emailResult.status === "fulfilled") {
            const alertIds = emailResult.value;

            setScanResult(current => {
                if (!current) return current;

                return {
                    ...current,
                    patients: current.patients.map(patient => ({
                        ...patient,
                        alertId: alertIds[patient.id],
                    })),
                };
            });
        } else {
            console.error("Email error:", emailResult.reason);
            setError("Patient scan completed, but email sending failed.");
        }

        // 5. Display AI summaries when ready.
        if (summaryResult.status === "fulfilled") {
            setSummaries(summaryResult.value);
        } else {
            console.error("Summary error:", summaryResult.reason);
            setError("Patient scan completed, but AI summaries failed.");
        }

    } catch (err) {
        setError(
            err instanceof Error
                ? err.message
                : "Database scan failed."
        );
    } finally {
        setLoading(false);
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


    async function handleResolvePatient(alertId: string) {
        if (resolvedAlertIds.includes(alertId) || loading) {
            return;
        }

        setError("");

        try {
            await resolveAlert(alertId);

            setResolvedAlertIds(previous =>
                [...new Set([...previous, alertId])]
            );

            const resolvedIds = await getResolvedAlertIds();

            setResolvedAlertIds(resolvedIds);

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Could not resolve alert."
            );
        }
    }


    function handleResolveFromGraph() {
        if (!selectedPatient?.alertId) {
            setError("No alert ID found for this patient.");
            return;
        }

        handleResolvePatient(selectedPatient.alertId);

        priorityListRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    }


    const selectedPatient = patients.find(
        p => p.id === selectedPatientId
    );

    const selectedPatientResolved =
        !!selectedPatient?.alertId &&
        resolvedAlertIds.includes(selectedPatient.alertId);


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

                    <div
                        ref={priorityListRef}
                        className="content-section"
                    >
                        <PatientPriorityList
                            patients={patients}
                            summaries={summaries}
                            selectedPatientId={selectedPatientId}
                            onSelectPatient={handleSelectPatient}
                            resolvedAlertIds={resolvedAlertIds}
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
                                    <p className="eyebrow">
                                        PATIENT DETAILS
                                    </p>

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
                                        loading ||
                                        selectedPatient.status === "No alert" ||
                                        selectedPatientResolved ||
                                        !selectedPatient.alertId
                                    }
                                >
                                    {selectedPatientResolved
                                        ? "Resolved"
                                        : "Resolve Alert"}
                                </button>

                            </div>

                            <PatientGraph
                                patients={patients}
                                summaries={summaries}
                                selectedPatientId={selectedPatientId}
                                onSelectPatient={setSelectedPatientId}
                            />
                        </section>
                    )}
                </>
            )}


            {/* EMPTY STATE */}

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
