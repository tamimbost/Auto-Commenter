// server.js (Node.js Proxy Server)
const express = require('express');
const { GoogleGenAI } = require('@google/genai');
const cors = require('cors');

const app = express();

// **************** কনফিগারেশন ****************
// Cross-Origin Resource Sharing (CORS) সেটআপ
app.use(cors()); 

// JSON body parse করার জন্য
app.use(express.json());

// আপনার আসল, গোপন Gemini API Key টি এখানে এনভায়রনমেন্ট ভ্যারিয়েবল থেকে লোড হবে।
const GEMINI_API_KEY = process.env.GEMINI_API_KEY; 

if (!GEMINI_API_KEY) {
    console.error("ERROR: GEMINI_API_KEY is not set in environment variables. Server will not be able to call AI.");
}

// এই Key ব্যবহার করে AI ইনস্ট্যান্স তৈরি করা হলো
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
const MODEL_NAME = 'gemini-2.5-flash'; // দ্রুত এবং সাশ্রয়ী মডেল


// **************** প্রম্পট তৈরির ফাংশন ****************
function generateAiPrompt(codeToComment, languageId, isEntireFile) {
    // নির্বাচিত অংশের জন্য প্রম্পট
    const selectionPrompt = `
You are a professional software documentation expert.

Analyze the following selected code snippet and generate professional, concise comments inline or in blocks.

Rules:
1. Add comments inline or near relevant code (not only at the top).
2. If a comment already exists:
    - Keep it.
    - If improvable, keep the old one and add your better version directly below.
3. Do not remove or overwrite existing comments.
4. Focus only on non-trivial logic, parameters, return values, and architectural parts.
5. Return ONLY the updated code snippet, no extra formatting or markdown.

Language: ${languageId}

Code:
\`\`\`${languageId}
${codeToComment}
\`\`\`
`;

    // পুরো ফাইলের জন্য প্রম্পট
    const filePrompt = `
You are an expert software developer specializing in writing clean, helpful documentation.

Analyze the following code carefully and add professional, concise comments ONLY where they add real value for future developers.

Rules:
1. Add comments inline or by code block (close to the relevant code), not only at the top of the file.
2. If a comment already exists:
    - Keep it as it is.
    - If the comment could be improved, keep the original one and then write your improved version directly below it.
3. Do not remove or overwrite existing comments.
4. Do not add comments for trivial or self-explanatory code.
5. Focus comments on complex logic, functions, parameters, return values, public APIs, and architectural parts.
6. Return ONLY the full updated code with comments. Do not add any explanation, markdown, or extra formatting outside the code.

The goal is to improve readability and maintainability of the code, without cluttering it.

Language: ${languageId}

Code:
\`\`\`${languageId}
${codeToComment}
\`\`\`
`;

    return isEntireFile ? filePrompt : selectionPrompt;
}


// **************** ১. প্রক্সি এন্ডপয়েন্ট ****************
app.post('/generate-comment', async (req, res) => {
    // API Key না থাকলে 500 ত্রুটি দিন
    if (!GEMINI_API_KEY) {
        return res.status(500).send({ error: 'Server configuration error: AI key missing.' });
    }
    
    // এক্সটেনশন থেকে আসা ডেটা
    const { code, language, isEntireFile } = req.body;

    if (!code || !language) {
        return res.status(400).send({ error: 'Missing code or language in request.' });
    }

    try {
        // আপনার ইউজার-ডিফাইন্ড প্রম্পটটি তৈরি করা হলো
        const prompt = generateAiPrompt(code, language, isEntireFile);
        
        // Gemini API কল
        const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: prompt,
        });

        let commentedCode = response.text.trim();
        
        // কোড ব্লক মার্কডাউন অপসারণের লজিক (সম্পূর্ণ করা হলো)
        // AI মডেল প্রায়শই আউটপুটকে ```language ... ``` দিয়ে ঘিরে রাখে।
        const codeBlockMatch = commentedCode.match(/```(?:\w+)?\s*([\s\S]*?)```/);
        
        // যদি কোড ব্লক পাওয়া যায়, তবে শুধু ভেতরের অংশটুকু নেওয়া হবে।
        if (codeBlockMatch && codeBlockMatch[1]) {
            commentedCode = codeBlockMatch[1].trim();
        } 
        // যদি কোড ব্লক না পাওয়া যায়, তবে পুরো আউটপুটটিই ব্যবহার করা হবে।

        // পরিষ্কার উত্তরটি এক্সটেনশনে ফেরত পাঠান
        res.json({ commentedCode: commentedCode });
        
    } catch (error) {
        console.error('Gemini API Error:', error);
        // ব্যবহারকারীকে সাধারণ ত্রুটি বার্তা দিন
        res.status(503).json({ error: 'AI service is temporarily unavailable. Check server logs.' });
    }
});

// **************** ২. সার্ভার চালু করা ****************
// হোস্টিং প্ল্যাটফর্মের জন্য একটি পোর্টের প্রয়োজন।
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Proxy Server running on port ${PORT}`);
});