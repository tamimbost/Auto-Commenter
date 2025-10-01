import * as vscode from "vscode";
import { GoogleGenerativeAI } from "@google/generative-ai";

// Extension activate হওয়ার সময় কল হয়
export function activate(context: vscode.ExtensionContext) {
  // নির্বাচিত কোডের জন্য কমেন্ট জেনারেট
  const autoCommentDisposable = vscode.commands.registerCommand(
    "auto-commenter.autoComment",
    async () => {
      await processCode(false); // শুধু selection
    }
  );

  // পুরো ফাইলের জন্য কমেন্ট জেনারেট
  const autoCommentFileDisposable = vscode.commands.registerCommand(
    "auto-commenter.autoCommentFile",
    async () => {
      await processCode(true); // পুরো ফাইল
    }
  );

  context.subscriptions.push(autoCommentDisposable, autoCommentFileDisposable);
}

// কোড প্রসেস করার ফাংশন
async function processCode(isEntireFile: boolean) {
  const config = vscode.workspace.getConfiguration("auto-commenter");
  const apiKey = config.get<string>("geminiApiKey");

  if (!apiKey || apiKey.trim().length === 0) {
    const action = await vscode.window.showErrorMessage(
      "⚠️ Gemini API Key is not set. Please configure it in settings.",
      "Open Settings"
    );
    if (action === "Open Settings") {
      vscode.commands.executeCommand(
        "workbench.action.openSettings",
        "auto-commenter.geminiApiKey"
      );
    }
    return;
  }

  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showInformationMessage("No active text editor is open!");
    return;
  }

  let selection: vscode.Range | vscode.Selection;
  let codeToComment: string;
  const document = editor.document;

  if (isEntireFile) {
    const firstLine = document.lineAt(0);
    const lastLine = document.lineAt(document.lineCount - 1);
    selection = new vscode.Range(firstLine.range.start, lastLine.range.end);
    codeToComment = document.getText();
  } else {
    selection = editor.selection;
    codeToComment = document.getText(selection);
  }

  if (codeToComment.trim().length === 0) {
    const message = isEntireFile
      ? "The file is empty. Nothing to comment."
      : "Please select the code segment you want to comment.";
    vscode.window.showInformationMessage(message);
    return;
  }

  const languageId = document.languageId;

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: "🤖 AI is generating comments...",
      cancellable: false,
    },
    async () => {
      try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

        const prompt = isEntireFile
          ? `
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
`
          : `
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

        const result = await model.generateContent(prompt);
        const response = await result.response;
        let commentedCode = response.text();

        if (commentedCode) {
          // Markdown ``` fences remove
          commentedCode = commentedCode.replace(/^```[a-z]*\n|```$/g, "").trim();

          await editor.edit((editBuilder) => {
            editBuilder.replace(selection, commentedCode);
          });
          vscode.window.showInformationMessage("✅ AI comments added successfully!");
        } else {
          vscode.window.showErrorMessage("❌ AI failed to generate comments.");
        }
      } catch (error: any) {
        console.error("Gemini API Error:", error);
        vscode.window.showErrorMessage(
          `❌ AI failed: ${error.message || error}`
        );
      }
    }
  );
}

// Extension deactivate
export function deactivate() {}
