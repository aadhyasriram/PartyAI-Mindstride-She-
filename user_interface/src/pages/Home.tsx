
import { useState, useRef, useEffect } from "react";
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
    const [scanResult, setScanResult] = useState<ScanResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [summaries, setSummaries] = useState<Record<string, string>>({});
    const [selectedPatientId, setSelectedPatientId] = useState("");
    const [resolvedAlertIds, setResolvedAlertIds] = useState<string[]>([]);

    const graphRef = useRef<HTMLDivElement>(null);
    const priorityListRef = useRef<HTMLDivElement>(null);
    const demoLoaded = useRef(false);
    const demoGraphScrolled = useRef(false);

    const patients: Patient[] = scanResult?.patients ?? [];

    const activeAlerts = patients.filter(
        p =>
            (p.status === "Emergency" || p.status === "High") &&
            (!p.alertId || !resolvedAlertIds.includes(p.alertId))
    ).length;

    const resolveCount = patients.filter(
        p => p.alertId && resolvedAlertIds.includes(p.alertId)
    ).length;

    const incompleteCount = patients.filter(
        p => p.status === "Incomplete"
    ).length;

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);

        if (params.get("demo") !== "1" || demoLoaded.current) {
            return;
        }

        demoLoaded.current = true;

        async function loadDemoDatabase() {
            setLoading(true);
            setError("");

            try {
                const response = await fetch(
                    `${import.meta.env.BASE_URL}demo-patients.xlsx`
                );

                if (!response.ok) {
                    throw new Error("Could not load demo database.");
                }

                const blob = await response.blob();

                const demoFile = new File(
                    [blob],
                    "Project 5 sample data.xlsx",
                    {
                        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    }
                );

                setFile(demoFile);

                const result = await scanDatabase(demoFile, false);

                const [aiSummaries, resolvedIds] = await Promise.all([
                    generateSummary(demoFile),
                    getResolvedAlertIds()
                ]);

                const requestedPatient = params.get("patient");

                const targetPatient = result.patients.find(
                    p => p.id === requestedPatient
                );

                setScanResult(result);
                setSummaries(aiSummaries);
                setResolvedAlertIds(resolvedIds);

                setSelectedPatientId(
                    targetPatient?.id ??
                    result.patients[0]?.id ??
                    ""
                );

                if (requestedPatient && !targetPatient) {
                    setError("Requested patient was not found.");
                }

            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Could not load demo dashboard."
                );
            } finally {
                setLoading(false);
            }
        }

        void loadDemoDatabase();
    }, []);

    useEffect(() => {
        if (!scanResult || loading || demoGraphScrolled.current) {
            return;
        }

        const params = new URLSearchParams(window.location.search);
        const requestedPatient = params.get("patient");

        if (
            params.get("demo") === "1" &&
            requestedPatient &&
            selectedPatientId === requestedPatient &&
            graphRef.current
        ) {
            demoGraphScrolled.current = true;

            graphRef.current.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    }, [scanResult, selectedPatientId, loading]);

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
            // Start all requests concurrently
            const scanPromise = scanDatabase(file, false);
            const emailPromise = sendAlertEmails(file);
            const summaryPromise = generateSummary(file);
            const resolvedPromise = getResolvedAlertIds();

            // Wait only for the initial scan
            const result = await scanPromise;

            // Display patient data immediately
            setScanResult(result);

            setSelectedPatientId(
                result.patients.find(
                    p => p.id === selectedPatientId
                )?.id ??
                result.patients[0]?.id ??
                ""
            );

            setLoading(false);

            // Wait for the remaining operations
            const [emailResult, summaryResult, resolvedResult] =
                await Promise.allSettled([
                    emailPromise,
                    summaryPromise,
                    resolvedPromise
                ]);

            if (emailResult.status === "fulfilled") {
                const alertIds = emailResult.value;

                setScanResult(current => {
                    if (!current) return current;

                    return {
                        ...current,
                        patients: current.patients.map(patient => ({
                            ...patient,
                            alertId: alertIds[patient.id] ?? patient.alertId
                        }))
                    };
                });
            } else {
                console.error("Email error:", emailResult.reason);
                setError("Scan completed, but email sending failed.");
            }

            if (summaryResult.status === "fulfilled") {
                setSummaries(summaryResult.value);
            } else {
                console.error("Summary error:", summaryResult.reason);
                setError("Scan completed, but AI summaries failed.");
            }

            if (resolvedResult.status === "fulfilled") {
                setResolvedAlertIds(resolvedResult.value);
            } else {
                console.error("Resolved alerts error:", resolvedResult.reason);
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
                block: "start"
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

            setResolvedAlertIds(previous => [
                ...new Set([...previous, alertId])
            ]);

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

    async function handleResolveFromGraph() {
        if (!selectedPatient?.alertId) {
            setError("No alert ID found for this patient.");
            return;
        }

        await handleResolvePatient(selectedPatient.alertId);

        priorityListRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start"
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

            <section className="page-intro">
                <div>
                    <p className="eyebrow">OVERVIEW</p>

                    <h1>Patient Monitoring</h1>

                    <p className="muted">
                        Monitor patient check-ins, identify alerts,
                        and review changes over time.
                    </p>
                </div>
            </section>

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
                            disabled={loading}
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

                {loading && (
                    <p className="muted">
                        Analyzing patient database...
                    </p>
                )}

                {error && (
                    <p className="error-message">
                        {error}
                    </p>
                )}
            </section>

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

            {!scanResult && (
                <section className="empty-state">
                    <div className="empty-icon">▤</div>

                    <h2>
                        {loading
                            ? "Loading patient database..."
                            : "Your dashboard is ready"}
                    </h2>

                    <p>
                        {loading
                            ? "Analyzing patient check-ins and generating summaries."
                            : "Upload a patient database and scan it to view patient priorities and check-in trends."}
                    </p>
                </section>
            )}

            <footer className="dashboard-footer">
                <p>
                    Hackathon prototype. Not a medical device.
                    It gives no medical advice and uses made-up data only.
                </p>

                <span>Mindstride · Provider Portal</span>
            </footer>

        </main>
    );
}