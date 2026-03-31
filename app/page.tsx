"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area
} from "recharts";
import Papa from "papaparse";

// --- Types ---
interface StudentData {
  id: string;
  studentId: string;
  title: string;
  firstName: string;
  lastName: string;
  fullName: string;
  preTest: number;
  postTest: number;
  threeWords: string;
  knowledge: string;
}

// --- Icons & UI Components ---

const DNAIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
    <path d="M15 2l-6 6" />
    <path d="M9 16l6 6" />
  </svg>
);

const CheckIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const RefreshIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M3 21v-5h5" />
  </svg>
);

const MiniSparkline = ({ data, color }: { data: number[], color: string }) => {
  const chartData = data.map((val, i) => ({ value: val, index: i }));
  return (
    <div className="h-8 w-24">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData}>
          <Area type="monotone" dataKey="value" stroke={color} fill={color} fillOpacity={0.1} strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

// --- Constants ---
const GOOGLE_SHEET_ID = "1xemk5CvItiO0fNHpIu4JRk1g8bmqb7PeGHrG3tka8ro";
const SCHOOLS = ["รร.อุทัย", "รร.จ.ภ.สุพรรณบุรี"];

export default function Dashboard() {
  const [selectedSchool, setSelectedSchool] = useState<string>("");
  const [students, setStudents] = useState<StudentData[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<StudentData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [aiAnalysis, setAiAnalysis] = useState<string>("");
  const [loadingAI, setLoadingAI] = useState<boolean>(false);

  // Statistics
  const stats = useMemo(() => {
    if (students.length === 0) return { avgPre: 0, avgPost: 0, growth: 0 };
    const avgPre = students.reduce((sum, s) => sum + s.preTest, 0) / students.length;
    const avgPost = students.reduce((sum, s) => sum + s.postTest, 0) / students.length;
    const growth = avgPre > 0 ? ((avgPost - avgPre) / avgPre) * 100 : 0;
    return {
      avgPre: Number(avgPre.toFixed(1)),
      avgPost: Number(avgPost.toFixed(1)),
      growth: Number(growth.toFixed(1))
    };
  }, [students]);

  // Comparison Data for the main chart
  const benchmarkingData = useMemo(() => {
    if (!selectedStudent) return [];
    return [
      { name: "คะแนนก่อนเรียน (Pre-test)", "คะแนนของนักเรียน": selectedStudent.preTest, "ค่าเฉลี่ยทั้งห้อง": stats.avgPre },
      { name: "คะแนนหลังเรียน (Post-test)", "คะแนนของนักเรียน": selectedStudent.postTest, "ค่าเฉลี่ยทั้งห้อง": stats.avgPost },
    ];
  }, [selectedStudent, stats]);

  // Fetch Data - ROBUST PARSING VERSION
  useEffect(() => {
    if (!selectedSchool) {
      setStudents([]);
      setSelectedStudent(null);
      setIsLoaded(false);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      const url = `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${selectedSchool}`;

      Papa.parse(url, {
        download: true,
        header: false, // Switch to false to manually handle header row
        complete: (results) => {
          const rawData = results.data as any[][];
          if (rawData.length < 2) {
            setLoading(false);
            return;
          }

          // 1. Find the header row (scanning for fixed anchors like 'เลขประจำตัว' or 'ชื่อ - สกุล')
          let headerRowIndex = -1;
          for (let i = 0; i < Math.min(10, rawData.length); i++) {
            const row = rawData[i];
            if (row.some(cell => cell && (cell.toString().includes("เลขประจำตัว") || cell.toString().includes("ชื่อ - สกุล")))) {
              headerRowIndex = i;
              break;
            }
          }

          if (headerRowIndex === -1) {
            console.error("DEBUG: Header row not found in first 10 lines.");
            setLoading(false);
            return;
          }

          const headers = rawData[headerRowIndex].map(h => h?.toString().trim() || "");
          const dataRows = rawData.slice(headerRowIndex + 1);

          console.log("DEBUG: Discovered Headers at index", headerRowIndex, ":", headers);

          // 2. Helper to get value based on header name index or fuzzy match
          const getVal = (row: any[], keys: string[]) => {
            for (const key of keys) {
              const idx = headers.findIndex(h => h.includes(key));
              if (idx !== -1 && row[idx] !== undefined && row[idx] !== null) return row[idx].toString();
            }
            return "-";
          };

          const parsedData: StudentData[] = dataRows
            .filter(row => row[headers.indexOf("เลขประจำตัว")] || row[headers.indexOf("ชื่อ - สกุล")])
            .map(row => ({
              id: getVal(row, ["เลขที่"]),
              studentId: getVal(row, ["เลขประจำตัว"]),
              title: getVal(row, ["คำนำหน้า"]),
              firstName: getVal(row, ["ชื่อ"]),
              lastName: getVal(row, ["สกุล"]),
              fullName: getVal(row, ["ชื่อ - สกุล", "ชื่อ-สกุล"]),
              preTest: Number(getVal(row, ["คะแนนก่อนเรียน"])) || 0,
              postTest: Number(getVal(row, ["คะแนนหลังเรียน"])) || 0,
              threeWords: getVal(row, ["สามคำให้กับคาบนี้", "สามคำสำหรับคาบนี้", "3 คำ", "ให้สามคำ"]),
              knowledge: getVal(row, ["ความรู้ที่ได้รับ", "ความรู้ที่ได้รับจากที่ได้เรียนเรื่องนี้", "สิ่งที่ได้รับจากการเรียน"])
            }));

          console.log("DEBUG: Final Parsed Data Sample:", parsedData[0]);
          setStudents(parsedData);
          setIsLoaded(true);
          setLoading(false);
        },
        error: (error) => {
          console.error("Error fetching data:", error);
          setLoading(false);
        }
      });
    };

    fetchData();
  }, [selectedSchool]);

  // Debug Selection
  useEffect(() => {
    if (selectedStudent) {
      console.log("DEBUG: Selected Student Updated:", selectedStudent);
    }
  }, [selectedStudent]);

  // Real AI Analysis Logic
  useEffect(() => {
    if (selectedStudent) {
      const getAIAnalysis = async () => {
        setLoadingAI(true);
        setAiAnalysis("Gemini 2.5 Flash กำลังวิเคราะห์ผลการเรียนรู้...");
        try {
          const response = await fetch("/api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ studentData: selectedStudent })
          });
          const data = await response.json();
          if (data.analysis) {
            setAiAnalysis(data.analysis);
          } else {
            setAiAnalysis("ไม่พบข้อมูลการวิเคราะห์ โปรดลองอีกครั้งในภายหลัง");
          }
        } catch (error) {
          console.error("AI Fetch error:", error);
          setAiAnalysis("ขออภัย ระบบวิเคราะห์ขัดข้อง (AI Connection Error)");
        } finally {
          setLoadingAI(false);
        }
      };

      getAIAnalysis();
    } else {
      setAiAnalysis("");
      setLoadingAI(false);
    }
  }, [selectedStudent]);

  const handleReset = () => {
    setSelectedSchool("");
    setSelectedStudent(null);
    setStudents([]);
    setIsLoaded(false);
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC] font-prompt">
      {/* Header */}
      <header className="bg-academic-navy text-white px-8 py-6 shadow-lg premium-gradient relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-32 -mt-32 blur-3xl"></div>
        <div className="max-w-7xl mx-auto flex justify-between items-center relative z-10">
          <div>
            <h1 className="text-3xl font-bold tracking-tight mb-1 font-inter text-white">Biology Performance Dashboard</h1>
            <p className="text-blue-100 opacity-80 text-sm">ระบบประเมินผลสัมฤทธิ์ทางการเรียนวิชาชีววิทยา (Benchmarking Analysis)</p>
          </div>
          {isLoaded && !loading && (
            <div className="flex items-center gap-2 bg-emerald-500/20 px-3 py-1.5 rounded-full border border-emerald-400/30">
              <CheckIcon className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-medium text-white">Loaded Successfully</span>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-8 py-10 w-full flex-1">
        {/* Filters Bar */}
        <div className="glass-card rounded-2xl p-6 mb-10 flex flex-wrap items-end gap-6 academic-shadow font-prompt">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 ml-1">เลือกสถานศึกษา (School)</label>
            <select
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer academic-shadow"
              value={selectedSchool}
              onChange={(e) => setSelectedSchool(e.target.value)}
            >
              <option value="">-- กรุณาเลือกโรงเรียน --</option>
              {SCHOOLS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 ml-1">เลือกนักเรียน (Student Selection)</label>
            <select
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer academic-shadow disabled:opacity-50"
              value={selectedStudent?.studentId || ""}
              onChange={(e) => setSelectedStudent(students.find(s => s.studentId === e.target.value) || null)}
              disabled={!isLoaded || loading}
            >
              <option value="">-- กรุณาเลือกชื่อนักเรียน --</option>
              {students.map(s => <option key={s.studentId} value={s.studentId}>{s.fullName}</option>)}
            </select>
          </div>

          <button
            onClick={handleReset}
            className="px-6 py-3 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 hover:text-red-500 hover:border-red-200 transition-all font-medium flex items-center gap-2 academic-shadow group"
          >
            <RefreshIcon className="w-4 h-4 group-active:rotate-180 transition-transform duration-500" />
            Reset Filters
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="w-12 h-12 border-4 border-blue-200 border-t-academic-navy rounded-full animate-spin"></div>
          </div>
        )}

        {isLoaded && !loading && (
          <>
            {/* KPI Section */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
              <KPICard
                label="Pre-test Avg (Class)"
                value={`${stats.avgPre}/20`}
                trend={[8, 10, 9, 11, stats.avgPre]}
                color="#818CF8"
              />
              <KPICard
                label="Post-test Avg (Class)"
                value={`${stats.avgPost}/20`}
                trend={[12, 15, 14, 16, stats.avgPost]}
                color="#10B981"
              />
              <KPICard
                label="Success Rate (Growth)"
                value={`+${stats.growth}%`}
                trend={[2, 5, 10, 15, stats.growth]}
                color="#F59E0B"
              />
            </div>

            {selectedStudent ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Benchmarking Comparison Chart */}
                <div className="lg:col-span-2 space-y-8 animate-in fade-in slide-in-from-left-4 duration-500">
                  <div className="bg-white p-8 rounded-2xl border border-slate-100 academic-shadow h-full flex flex-col min-h-[500px]">
                    <h3 className="text-lg font-bold text-slate-800 mb-6 flex justify-between items-center border-b border-slate-50 pb-4">
                      Performance Benchmarking: {selectedStudent.fullName} vs Class
                      <span className="text-xs font-normal text-slate-400">การวิเคราะห์ระดับบุคคลรายวิชาชีววิทยา</span>
                    </h3>
                    <div className="flex-1 w-full mt-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={benchmarkingData} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 13, fill: "#1E293B", fontWeight: 600 }}
                            dy={10}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            ticks={[0, 5, 10, 15, 20]}
                            tick={{ fontSize: 12, fill: "#94A3B8" }}
                            domain={[0, 20]}
                          />
                          <Tooltip
                            cursor={{ fill: "#F8FAFC" }}
                            contentStyle={{ backgroundColor: "#1E293B", border: "none", borderRadius: "12px", color: "#fff", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)" }}
                            itemStyle={{ fontSize: "12px" }}
                          />
                          <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingTop: "0px", paddingBottom: "20px" }} />
                          <Bar
                            dataKey="คะแนนของนักเรียน"
                            name="คะแนนของนักเรียน"
                            fill="#002147"
                            radius={[6, 6, 0, 0]}
                            barSize={60}
                            animationDuration={1500}
                          />
                          <Bar
                            dataKey="ค่าเฉลี่ยทั้งห้อง"
                            name="ค่าเฉลี่ยทั้งห้อง"
                            fill="#C5A022"
                            radius={[6, 6, 0, 0]}
                            barSize={60}
                            animationDuration={2000}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Sidebar: Profile & AI */}
                <div className="space-y-8 flex flex-col h-full">
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 academic-shadow border-l-4 border-l-academic-navy flex-1 overflow-y-auto max-h-[450px]">
                    <h4 className="text-xs uppercase tracking-widest text-slate-400 font-bold mb-4 flex items-center gap-2">
                      Student Profile
                    </h4>
                    <div className="space-y-4">
                      <div className="flex justify-between items-end border-b border-slate-50 pb-3">
                        <span className="text-sm text-slate-500">ชื่อ-สกุล</span>
                        <span className="font-bold text-slate-800 text-right">{selectedStudent.fullName}</span>
                      </div>
                      <div className="flex justify-between items-end border-b border-slate-50 pb-3">
                        <span className="text-sm text-slate-500">รหัสประจำตัว</span>
                        <span className="font-medium text-slate-600">{selectedStudent.studentId}</span>
                      </div>
                      <div className="pt-4 space-y-4">
                        <div>
                          <p className="text-[10px] uppercase text-slate-400 font-bold mb-1">สามคำให้กับคาบนี้</p>
                          <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg italic font-medium">"{selectedStudent.threeWords}"</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-slate-400 font-bold mb-1">ความรู้ที่ได้รับ</p>
                          <p className="text-sm text-slate-700 leading-relaxed italic">{selectedStudent.knowledge}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-academic-navy p-6 rounded-2xl academic-shadow relative overflow-hidden group flex-1 min-h-[350px]">
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                      <DNAIcon className="w-24 h-24 text-white rotate-45" />
                    </div>
                    <div className="relative z-10 h-full flex flex-col">
                      <h4 className="flex items-center gap-2 text-white font-bold mb-4 px-2 py-1 bg-white/10 rounded-lg w-fit">
                        <span className="bg-emerald-400 w-2 h-2 rounded-full animate-pulse"></span>
                        AI Progress Analysis
                      </h4>
                      <p className="text-white text-lg font-medium leading-relaxed mb-4 font-inter">
                        Insight Matrix
                      </p>
                      <div className="overflow-y-auto flex-1 pr-2 custom-scrollbar">
                        {loadingAI ? (
                          <div className="space-y-3 pt-4">
                            <div className="h-4 bg-white/10 rounded animate-pulse w-3/4"></div>
                            <div className="h-4 bg-white/10 rounded animate-pulse w-full"></div>
                            <div className="h-4 bg-white/10 rounded animate-pulse w-5/6"></div>
                            <p className="text-white/40 text-[10px] italic mt-4">Gemini 2.5 Flash กำลังประมวลผลข้อมูล...</p>
                          </div>
                        ) : (
                          <p className="text-blue-100/90 text-sm leading-relaxed whitespace-pre-line font-light italic border-t border-white/10 pt-4 pb-6">
                            {aiAnalysis}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[500px] border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center p-12 text-center text-slate-400 bg-white/50 animate-in fade-in duration-1000">
                <div className="bg-slate-100 p-8 rounded-full mb-8 academic-shadow">
                  <DNAIcon className="w-16 h-16 text-slate-300" />
                </div>
                <h3 className="text-xl font-bold text-slate-600 mb-2 font-inter text-emerald-800">Ready for Benchmarking Analysis</h3>
                <p className="text-sm leading-relaxed max-w-[320px] text-slate-500 italic">กรุณาเลือกรายชื่อนักเรียนจากรายการด้านบนเพื่อเปิดดูรายงานการวิเคราะห์เปรียบเทียบกับค่าเฉลี่ยของห้องเรียนแบบเชิงลึก</p>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="bg-white border-t border-slate-100 py-8 px-8 text-center text-slate-400 text-xs mt-10">
        <p>© 2026 Biology Academic Division. All rights reserved. | Benchmarking Suite v2.1 (Robust Parsing Enabled)</p>
      </footer>

      {/* Scrollbar CSS */}
      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.05); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.3); }
      `}</style>
    </div>
  );
}

function KPICard({ label, value, trend, color }: { label: string, value: string, trend: number[], color: string }) {
  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 academic-shadow group hover:border-academic-navy/10 transition-all duration-300 transform hover:-translate-y-1">
      <div className="flex justify-between items-start mb-4">
        <div className="p-2 bg-slate-50 rounded-lg group-hover:bg-academic-navy/5 transition-colors">
          <DNAIcon className="w-5 h-5 text-slate-400 group-hover:text-academic-navy transition-colors" />
        </div>
        <MiniSparkline data={trend} color={color} />
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-1">{label}</p>
        <p className="text-2xl font-black text-slate-800 tracking-tight">{value}</p>
      </div>
    </div>
  );
}