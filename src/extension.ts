import * as vscode from "vscode";
// প্রক্সি সার্ভারকে HTTP কল করার জন্য node-fetch ব্যবহার করা হলো
// নিশ্চিত করুন যে আপনি এই প্রোজেক্টে npm install node-fetch @types/node-fetch করেছেন।
import fetch from 'node-fetch'; 
import { Range } from "vscode"; // Range টাইপ ইম্পোর্ট করা হলো

// ************** ১. কনফিগারেশন **************

// *** গুরুত্বপূর্ণ: এই ঠিকানাটি আপনার হোস্ট করা Vercel/Cloud Run সার্ভারের URL হবে ***
// Vercel-এ স্থাপন করার পর অবশ্যই এই URL পরিবর্তন করতে হবে।
// আপাতত লোকাল বা একটি প্লেসহোল্ডার URL ব্যবহার করা হলো:
const SERVER_URL = 'http://localhost:3000/generate-comment'; 
// অথবা Vercel-এর উদাহরণ: 'https://your-ai-proxy-name.vercel.app/generate-comment';

// **********************************************


// Extension activate হওয়ার সময় কল হয়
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
  // API Key চেক করার লজিক সরিয়ে দেওয়া হলো। এখন সার্ভার আপনার Key ব্যবহার করবে।

  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showInformationMessage("No active text editor is open!");
    return;
  }

  let selection: vscode.Range | vscode.Selection;
  let codeToComment: string;
  const document = editor.document;

  if (isEntireFile) {
    // পুরো ফাইল সিলেক্ট করা
    const firstLine = document.lineAt(0);
    const lastLine = document.lineAt(document.lineCount - 1);
    selection = new Range(firstLine.range.start, lastLine.range.end);
    codeToComment = document.getText();
  } else {
    // নির্বাচিত কোড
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
      title: "🤖 AI is contacting proxy server to generate comments...",
      cancellable: false,
    },
    async () => {
      try {
        // ************** ২. আপনার প্রক্সি সার্ভারকে কল করা **************
        const response = await fetch(SERVER_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                code: codeToComment,
                language: languageId,
                isEntireFile: isEntireFile // সার্ভারের জন্য অতিরিক্ত তথ্য
            }),
        });
        
        const data = await response.json() as { commentedCode?: string; error?: string };

        // সার্ভার থেকে এরর এলে (যেমন 500 বা 400 স্ট্যাটাস)
        if (response.status !== 200 || data.error) {
            // সার্ভার থেকে আসা ত্রুটি বার্তা ব্যবহার করা
            throw new Error(data.error || `Proxy Server failed with status: ${response.status}`);
        }

        let commentedCode = data.commentedCode;

        if (commentedCode) {
          // সার্ভার যেহেতু আউটপুট পরিষ্কার করে দেবে, তাই ক্লায়েন্ট-সাইডে অতিরিক্ত cleanup প্রয়োজন নেই।
          // শুধুমাত্র নিশ্চিত করার জন্য trim ব্যবহার করা হলো।
          commentedCode = commentedCode.trim(); 

          await editor.edit((editBuilder) => {
            editBuilder.replace(selection, commentedCode);
          });
          vscode.window.showInformationMessage("✅ AI comments added successfully!");
        } else {
          vscode.window.showErrorMessage("❌ AI failed to generate comments or received empty response.");
        }
      } catch (error: any) {
        console.error("Proxy Server Communication Error:", error);
        vscode.window.showErrorMessage(
          `❌ AI failed: ${error.message}. Is your proxy server running and is the URL correct?`
        );
      }
    }
  );
}

// Extension deactivate
export function deactivate() {}