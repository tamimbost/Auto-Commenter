// Import the VS Code module API
import * as vscode from 'vscode';
// Import the Gemini SDK
import { GoogleGenAI } from '@google/genai';

// ************** 1. AI CLIENT SETUP **************
const apiKey = process.env.GEMINI_API_KEY; 
const ai = new GoogleGenAI({ apiKey }); 

export function activate(context: vscode.ExtensionContext) {

    let disposable = vscode.commands.registerCommand('auto-commenter.autoComment', async () => {
        
        if (!apiKey) {
             vscode.window.showErrorMessage('Gemini API Key is not set. Please set GEMINI_API_KEY and restart VS Code.');
             return;
        }

        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showInformationMessage('No active text editor is open!');
            return;
        }

        const selection = editor.selection;
        let selectedCode = editor.document.getText(selection);

        if (selectedCode.trim().length === 0) {
            vscode.window.showInformationMessage('Please select the code segment you want to comment.');
            return;
        }

        const languageId = editor.document.languageId;
        
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: "AI is generating comments...",
            cancellable: false
        }, async () => {
            try {
                const prompt = `You are a professional software documentation expert. 
Analyze the following code and generate concise, professional comments (docstrings or inline), 
following the conventions of the given language. 
Return ONLY the code with comments added.

Language: ${languageId}

Code:
${selectedCode}`;

                const response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: prompt,
                });

                let commentedCode = response.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

                if (commentedCode) {
                    // Remove markdown fences if present
                    commentedCode = commentedCode.replace(/```[\s\S]*?```/g, (match) => {
                        return match.replace(/```[a-zA-Z]*/g, "").replace(/```/g, "").trim();
                    });

                    await editor.edit(editBuilder => {
                        editBuilder.replace(selection, commentedCode!);
                    });
                    vscode.window.showInformationMessage('✅ AI comments added successfully!');
                } else {
                    vscode.window.showErrorMessage('AI failed to generate any comments.');
                }

            } catch (error) {
                console.error("Gemini API Error:", error);
                vscode.window.showErrorMessage('❌ AI failed. Check your API Key or network.');
            }
        });
    });

    context.subscriptions.push(disposable);
}

export function deactivate() {}
