import { NextRequest, NextResponse } from "next/server";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODEL_NAME = "gemini-2.5-flash";

export async function POST(req: NextRequest) {
  try {
    if (!GEMINI_API_KEY) {
      console.error("CRITICAL ERROR: GEMINI_API_KEY is not defined in environment variables.");
      return NextResponse.json({ error: "API Configuration missing (GEMINI_API_KEY)" }, { status: 500 });
    }

    const { studentData } = await req.json();

    if (!studentData) {
      return NextResponse.json({ error: "Missing student data" }, { status: 400 });
    }

    const prompt = `
      คุณเป็นผู้เชี่ยวชาญด้านการวัดและประเมินผลทางการศึกษา (Educational Assessment Expert) 
      งานของคุณคือวิเคราะห์ความก้าวหน้าและการเรียนรู้ของนักเรียนรายบุคคลจากข้อมูลดิบที่ได้รับ
      
      ข้อมูลนักเรียน:
      - ชื่อ-สกุล: ${studentData.fullName}
      - คะแนน Pre-test: ${studentData.preTest} / 20
      - คะแนน Post-test: ${studentData.postTest} / 20
      - สิ่งที่สะท้อนใน 3 คำ: "${studentData.threeWords}"
      - ความรู้ที่ได้รับ: "${studentData.knowledge}"
      
      คำแนะนำในการวิเคราะห์:
      1. วิเคราะห์พัฒนาการ (Progress): ดูจากส่วนต่างคะแนน Pre/Post และประเมินว่านักเรียนมีความก้าวหน้าอย่างไร
      2. วิเคราะห์ทัศนคติ (Engagement): วิเคราะห์จาก "3 คำ" ว่านักเรียนรู้สึกอย่างไรกับบทเรียน
      3. วิเคราะห์ความเข้าใจ (Knowledge Synthesis): วิเคราะห์จากข้อความ "ความรู้ที่ได้รับ" ว่านักเรียนจับประเด็นสำคัญได้ถูกต้องหรือไม่
      4. ให้คำแนะนำ (Actionable Feedback): แนะนำแนวทางพัฒนาเฉพาะตัวสำหรับนักเรียนคนนี้
      
      กฎการตอบกลับ:
      - ใช้ภาษาไทยที่เป็นทางการแต่เข้าถึงง่าย (Professional & Encouraging)
      - จัดรูปแบบให้อ่านง่าย มีหัวข้อชัดเจน
      - กระชับและได้ใจความ
      - ไม่ต้องพูดยินดีตอนเริ่มต้น ให้เข้าเรื่องการวิเคราะห์ทันที
    `;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      }
    );

    const data = await response.json();

    // DEBUG: Log the full response to the terminal
    if (data.error) {
      console.error("DEBUG: Gemini API returned an error:", data.error);
    }

    const analysis = data?.candidates?.[0]?.content?.parts?.[0]?.text || "ไม่สามารถวิเคราะห์ข้อมูลได้ในขณะนี้";

    return NextResponse.json({ analysis });
  } catch (error) {
    console.error("AI Analysis (SERVER SIDE) Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
