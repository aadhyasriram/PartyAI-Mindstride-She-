
export type Metric = "summary"|"mood" | "pain" | "sleep";

export type CheckIn = {
    date: string;
    mood: number | null;
    pain: number | null;
    sleep: number | null;
    symptoms: string | null;
};

export type Patient = {
    id: string;
    lastCheckIn: string;
    status: "Emergency" | "High" | "No alert" | "Incomplete";
    summary: string;
    alertId?:string;

    baseline: {
        mood: number | null;
        pain: number | null;
        sleep: number | null;
    };

    checkIns: CheckIn[];
    alertReason: string;
    alertTypes: string[];
};

export type ScanResponse = {
    status: "ok";
    tables: string[];
    baselines: Record<string, unknown>[];
    alert_decisions: Record<string, unknown>[];
    patients: Patient[];
};
