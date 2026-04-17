/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { 
  Upload, 
  FileText, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight, 
  Zap,
  BookOpen,
  MessageSquare,
  ChevronRight,
  Layout,
  Type as FontIcon,
  Settings,
  History,
  Info
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { GoogleGenAI, Type } from "@google/genai";
import { DocumentAnalysis, AnalysisStatus } from "./types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState<string>("");
  const [status, setStatus] = useState<AnalysisStatus>("idle");
  const [analysis, setAnalysis] = useState<DocumentAnalysis | null>(null);
  const [activeTab, setActiveTab] = useState<"summary" | "improvements" | "keypoints" | "suggestions">("summary");
  const [error, setError] = useState<string | null>(null);
  const [chatMessage, setChatMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<{ role: "user" | "model"; text: string }[]>([]);
  const [isChatting, setIsChatting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatHistory]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.type !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        setError("Please upload a .docx file.");
        return;
      }
      setFile(selectedFile);
      setRawText("");
      setAnalysis(null);
      setError(null);
      setStatus("uploading");

      const formData = new FormData();
      formData.append("file", selectedFile);

      try {
        const response = await fetch("/api/parse-docx", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          throw new Error("Failed to parse document");
        }

        const data = await response.json();
        setRawText(data.text);
        analyzeDocument(data.text);
      } catch (err: any) {
        setError(err.message);
        setStatus("error");
      }
    }
  };

  const analyzeDocument = async (text: string) => {
    setStatus("analyzing");
    try {
      const prompt = `
        Analyze the following document text and provide a comprehensive intelligence report in JSON format.
        Document text: "${text.substring(0, 30000)}" 
        
        The JSON must follow this schema:
        {
          "summary": {
            "short": "2-3 lines overview",
            "detailed": "detailed paragraph",
            "sections": [{ "title": "string", "content": "string" }]
          },
          "improvements": {
            "grammar": [{ "original": "string", "corrected": "string", "reason": "string" }],
            "tone": "description of current tone and how to improve it",
            "readabilityScore": 0-100,
            "readabilityLevel": "e.g. Grade 10, Professional, Simple"
          },
          "keyPoints": ["string"],
          "suggestions": [{ "title": "string", "description": "string", "action": "string" }]
        }
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.OBJECT,
                properties: {
                  short: { type: Type.STRING },
                  detailed: { type: Type.STRING },
                  sections: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        content: { type: Type.STRING }
                      }
                    }
                  }
                }
              },
              improvements: {
                type: Type.OBJECT,
                properties: {
                  grammar: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        original: { type: Type.STRING },
                        corrected: { type: Type.STRING },
                        reason: { type: Type.STRING }
                      }
                    }
                  },
                  tone: { type: Type.STRING },
                  readabilityScore: { type: Type.NUMBER },
                  readabilityLevel: { type: Type.STRING }
                }
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    action: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });

      const result = JSON.parse(response.text || "{}");
      setAnalysis(result);
      setStatus("completed");
    } catch (err: any) {
      console.error(err);
      setError("AI analysis failed: " + err.message);
      setStatus("error");
    }
  };

  const handleAskAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;

    const userMsg = chatMessage;
    setChatMessage("");
    setChatHistory(prev => [...prev, { role: "user", text: userMsg }]);
    setIsChatting(true);

    try {
      const chat = ai.chats.create({
        model: "gemini-3-flash-preview",
        config: {
          systemInstruction: `You are DocMind AI, a document assistant. Answer questions based on the document provided. Document context: ${rawText.substring(0, 20000)}`
        }
      });

      const response = await chat.sendMessage(userMsg);
      setChatHistory(prev => [...prev, { role: "model", text: response.text || "I'm sorry, I couldn't process that." }]);
    } catch (err) {
      setChatHistory(prev => [...prev, { role: "model", text: "Error communicating with AI." }]);
    } finally {
      setIsChatting(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-bg-theme overflow-hidden">
      {/* Header */}
      <header className="h-16 bg-white border-b border-border-theme flex items-center justify-between px-6 shrink-0 z-50">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2 font-extrabold text-lg text-primary-theme">
            <span className="text-xl italic">◈</span> DocMind AI
          </div>
          {file && (
            <div className="hidden md:flex items-center gap-3">
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted bg-border-theme px-2 py-1 rounded">DRAFT</span>
              <span className="text-sm font-medium text-text-main flex items-center gap-2">
                <FileText className="w-4 h-4 text-text-muted" />
                {file.name}
              </span>
              <div className="h-6 w-px bg-border-theme" />
              <div className="text-[13px] font-medium text-primary-theme bg-primary-light px-3 py-1 rounded border border-primary-theme/10">
                {status === "completed" ? "Analyzed • Deep Extract" : "Processing..."}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4">
          <button 
            className="hidden sm:block bg-primary-theme text-white px-5 py-2 rounded-md font-semibold text-sm hover:bg-blue-700 transition-colors shadow-sm"
            onClick={() => window.print()}
          >
            Export Final Doc
          </button>
          {status === "completed" && (
            <button onClick={() => setStatus("idle")} className="p-2 text-text-muted hover:text-text-main transition-colors">
              <ArrowRight className="w-5 h-5 rotate-180" />
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-[240px] border-r border-border-theme bg-white p-5 flex flex-col gap-8 overflow-y-auto shrink-0 transition-all duration-300">
          <nav className="space-y-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted mb-3 flex items-center gap-2">
                <Layout className="w-3 h-3" /> Workspace
              </p>
              <div className="space-y-1">
                {(['summary', 'improvements', 'keypoints'] as const).map((tab) => (
                  <button
                    key={tab}
                    disabled={status !== "completed"}
                    onClick={() => setActiveTab(tab)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                      activeTab === tab && status === "completed"
                        ? "bg-primary-light text-primary-theme font-semibold shadow-sm"
                        : "text-text-muted hover:bg-gray-50 hover:text-text-main disabled:opacity-30 disabled:cursor-not-allowed"
                    }`}
                  >
                    {tab === 'summary' && <BookOpen className="w-4 h-4" />}
                    {tab === 'improvements' && <Sparkles className="w-4 h-4" />}
                    {tab === 'keypoints' && <Zap className="w-4 h-4" />}
                    {tab.charAt(0).toUpperCase() + tab.slice(1)} View
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted mb-3 flex items-center gap-2">
                <Sparkles className="w-3 h-3" /> Tone & Purpose
              </p>
              <div className="space-y-1">
                {(['Professional', 'Executive Summary', 'Academic Redraft']).map((item) => (
                  <button
                    key={item}
                    disabled
                    className="w-full text-left px-3 py-2 rounded-lg text-sm text-text-muted opacity-40 cursor-not-allowed"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </nav>

          <nav className="mt-auto border-t border-border-theme pt-6 space-y-1">
            <button className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-text-muted hover:bg-gray-50">
              <Settings className="w-4 h-4" /> Settings
            </button>
            <button className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-text-muted hover:bg-gray-50">
              <History className="w-4 h-4" /> History
            </button>
          </nav>
        </aside>

        {/* Content Area */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <AnimatePresence mode="wait">
            {status === "idle" ? (
              <motion.div 
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col items-center justify-center p-12 text-center"
              >
                <div className="max-w-2xl space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                  <h2 className="text-4xl font-extrabold tracking-tight text-text-main leading-tight">
                    Intelligence for your <br />
                    <span className="text-primary-theme underline decoration-primary-light underline-offset-8">static documents.</span>
                  </h2>
                  <p className="text-lg text-text-muted font-medium">
                    Upload a .docx file to extract executive summaries, refine tone, and generate professional insights automatically.
                  </p>
                  
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-12 group relative cursor-pointer mx-auto max-w-lg"
                  >
                    <div className="absolute -inset-1 bg-primary-theme rounded-2xl blur opacity-10 group-hover:opacity-20 transition duration-1000"></div>
                    <div className="relative bg-white border-2 border-dashed border-border-theme rounded-2xl p-12 space-y-4 hover:border-primary-theme/40 transition-all flex flex-col items-center">
                      <div className="w-16 h-16 bg-primary-light rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Upload className="w-8 h-8 text-primary-theme" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-lg font-bold">Upload Document</p>
                        <p className="text-sm text-text-muted">Select a .docx file to begin analysis</p>
                      </div>
                    </div>
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept=".docx"
                      className="hidden" 
                    />
                  </div>
                </div>
              </motion.div>
            ) : status === "uploading" || status === "analyzing" ? (
              <motion.div 
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col items-center justify-center space-y-8"
              >
                <div className="relative w-20 h-20">
                  <div className="absolute inset-0 border-4 border-primary-light rounded-full"></div>
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                    className="absolute inset-0 border-4 border-primary-theme border-t-transparent rounded-full shadow-[0_0_15px_rgba(37,99,235,0.2)]"
                  ></motion.div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Zap className="w-8 h-8 text-primary-theme" />
                  </div>
                </div>
                <div className="text-center space-y-2">
                  <h3 className="text-xl font-bold tracking-tight">
                    {status === "uploading" ? "Parsing Structure" : "Deep Synthesis"}
                  </h3>
                  <p className="text-text-muted text-sm max-w-xs animate-pulse font-medium">
                    Our document analyzer is currently extracting professional insights and refinements.
                  </p>
                </div>
              </motion.div>
            ) : status === "completed" && analysis && (
              <motion.div 
                key="completed"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 flex overflow-hidden bg-border-theme gap-[1px]"
              >
                {/* Pane 1: Original */}
                <div className="flex-1 bg-white flex flex-col overflow-hidden">
                  <div className="px-5 py-3 border-b border-border-theme bg-[#FCFDFE] flex justify-between items-center shrink-0">
                    <span className="text-[11px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                      Original Document
                    </span>
                    <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-text-muted rounded font-bold">READ ONLY</span>
                  </div>
                  <div className="flex-1 p-8 overflow-y-auto bg-white custom-scrollbar">
                    <div className="max-w-3xl mx-auto whitespace-pre-wrap font-sans text-[15px] leading-[1.8] text-text-muted/80 selection:bg-primary-light">
                      {rawText}
                    </div>
                  </div>
                </div>

                {/* Pane 2: Result */}
                <div className="flex-1 bg-white flex flex-col overflow-hidden">
                  <div className="px-5 py-3 border-b border-border-theme bg-[#FCFDFE] flex justify-between items-center shrink-0">
                    <span className="text-[11px] font-bold text-text-muted uppercase tracking-widest flex items-center gap-2">
                      {activeTab === 'summary' && 'Executive Synthesis'}
                      {activeTab === 'improvements' && 'Refinement Engine'}
                      {activeTab === 'keypoints' && 'Key Intelligence'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 bg-accent-light text-accent-theme rounded font-bold border border-accent-theme/10">98% CONFIDENCE</span>
                  </div>
                  <div className="flex-1 p-8 overflow-y-auto bg-white custom-scrollbar selection:bg-primary-light">
                    <div className="max-w-3xl mx-auto space-y-6">
                      <AnimatePresence mode="wait">
                        {activeTab === 'summary' && (
                          <motion.div key="summary" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                            <div className="space-y-4">
                              <h2 className="text-2xl font-extrabold text-primary-theme leading-tight italic">Synthesis Report</h2>
                              <p className="text-lg text-text-main font-semibold leading-relaxed border-l-4 border-primary-theme pl-6 bg-primary-light/30 py-4 rounded-r-lg">
                                {analysis.summary.short}
                              </p>
                            </div>
                            <div className="space-y-6">
                              {analysis.summary.sections.map((s, i) => (
                                <div key={i} className="space-y-2">
                                  <h4 className="text-[10px] font-extrabold text-text-muted uppercase tracking-widest">{s.title}</h4>
                                  <p className="text-[15px] text-text-main/80 leading-relaxed font-medium">{s.content}</p>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                        {activeTab === 'improvements' && (
                          <motion.div key="improvements" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                            <h2 className="text-2xl font-extrabold text-primary-theme italic">Grammar & Style</h2>
                            <div className="space-y-4">
                              {analysis.improvements.grammar.map((item, i) => (
                                <div key={i} className="p-5 border border-border-theme rounded-xl space-y-3 bg-gray-50/50 hover:border-primary-theme/20 transition-all">
                                  <div className="grid grid-cols-[1fr,24px,1fr] items-center gap-3">
                                    <div className="text-sm text-red-500 line-through font-medium opacity-60 italic">{item.original}</div>
                                    <ArrowRight className="w-4 h-4 text-text-muted" />
                                    <div className="text-sm text-accent-theme font-bold">{item.corrected}</div>
                                  </div>
                                  <div className="flex items-start gap-2 text-[11px] text-text-muted bg-white p-2 rounded border border-border-theme">
                                    <Info className="w-3 h-3 mt-0.5 shrink-0" />
                                    {item.reason}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                        {activeTab === 'keypoints' && (
                          <motion.div key="keypoints" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                            <h2 className="text-2xl font-extrabold text-primary-theme italic">Core Insights</h2>
                            <div className="grid grid-cols-1 gap-4 mt-6">
                              {analysis.keyPoints.map((point, i) => (
                                <div key={i} className="flex gap-4 p-5 bg-white border border-border-theme rounded-xl hover:shadow-sm transition-all group">
                                  <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center text-primary-theme font-bold text-xs shrink-0 group-hover:bg-primary-theme group-hover:text-white transition-all">
                                    {i + 1}
                                  </div>
                                  <p className="text-[15px] text-text-main font-semibold leading-relaxed pt-1">{point}</p>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Right Insights Panel */}
        {status === "completed" && analysis && (
          <aside className="w-[300px] border-l border-border-theme bg-white p-6 flex flex-col gap-6 overflow-y-auto shrink-0 z-10 custom-scrollbar">
            <div className="p-5 bg-bg-theme border border-border-theme rounded-xl text-center space-y-4 shadow-sm">
               <p className="text-[11px] font-bold text-text-muted uppercase tracking-widest">Readability Score</p>
               <div className="w-16 h-16 rounded-full border-[6px] border-accent-theme flex items-center justify-center text-xl font-extrabold text-text-main mx-auto">
                 {analysis.improvements.readabilityScore}
               </div>
               <div className="space-y-1">
                 <p className="text-[10px] font-bold text-text-muted uppercase">Target: Executive</p>
                 <p className="text-[13px] font-bold text-accent-theme">{analysis.improvements.readabilityLevel}</p>
               </div>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-bold text-text-muted uppercase tracking-widest flex items-center justify-between">
                Formatting Sug. 
                <span className="bg-primary-theme text-white text-[10px] px-1.5 py-0.5 rounded-full">{analysis.suggestions.length}</span>
              </p>
              <div className="space-y-3">
                {analysis.suggestions.map((s, i) => (
                  <div key={i} className="p-4 bg-amber-50 rounded-lg border-l-[3px] border-warning-theme space-y-1 hover:shadow-sm transition-all">
                    <p className="text-xs font-bold text-text-main">{s.title}</p>
                    <p className="text-[11px] text-text-muted leading-relaxed">{s.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-auto pt-6 border-t border-border-theme space-y-4">
               <div className="flex items-center gap-2 text-text-muted">
                 <MessageSquare className="w-4 h-4" />
                 <p className="text-[11px] font-bold uppercase tracking-widest">DocMind Chat</p>
               </div>
               
               <div className="h-40 overflow-y-auto space-y-3 p-3 bg-bg-theme rounded-xl border border-border-theme text-[12px] custom-scrollbar">
                  {chatHistory.length === 0 ? (
                    <p className="text-text-muted/60 italic text-center mt-12 px-4">Ask about chapter analysis or complex topics.</p>
                  ) : (
                    chatHistory.map((m, i) => (
                      <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[90%] p-2 rounded-lg ${m.role === 'user' ? 'bg-primary-theme text-white' : 'bg-white border border-border-theme text-text-main'}`}>
                          {m.text}
                        </div>
                      </div>
                    ))
                  )}
                  {isChatting && <div className="text-text-muted animate-pulse italic">Analyzing...</div>}
                  <div ref={chatEndRef} />
               </div>

               <form onSubmit={handleAskAI} className="flex gap-2">
                 <input 
                   type="text" 
                   value={chatMessage}
                   onChange={(e) => setChatMessage(e.target.value)}
                   placeholder="Ask anything..."
                   className="flex-1 bg-white border border-border-theme rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-1 focus:ring-primary-theme"
                 />
                 <button className="p-2 bg-primary-theme text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm">
                   <ArrowRight className="w-3 h-3" />
                 </button>
               </form>
            </div>
          </aside>
        )}
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e5e7eb; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #d1d5db; }
      `}</style>
    </div>
  );
}

