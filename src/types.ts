export interface DocumentAnalysis {
  summary: {
    short: string;
    detailed: string;
    sections: { title: string; content: string }[];
  };
  improvements: {
    grammar: { original: string; corrected: string; reason: string }[];
    tone: string;
    readabilityScore: number;
    readabilityLevel: string;
  };
  keyPoints: string[];
  suggestions: {
    title: string;
    description: string;
    action: string;
  }[];
}

export type AnalysisStatus = "idle" | "uploading" | "analyzing" | "completed" | "error";
