import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const javaDir = path.join(
  root,
  'node_modules/react-native-webview/android/src/main/java/com/reactnativecommunity/webview',
)
const chromeFile = path.join(javaDir, 'RNCWebChromeClient.java')
const webViewFile = path.join(javaDir, 'RNCWebView.java')
const bridgeFile = path.join(javaDir, 'HgtDialogBridge.java')
const dialogFile = path.join(javaDir, 'HgtWebDialog.java')

const IMPORT_MARKER = 'import android.os.Message;'
const EXTRA_IMPORTS = [
  'import android.webkit.JsPromptResult;',
  'import android.webkit.JsResult;',
]

const CHROME_METHODS = `
    // HGT_DIALOG_BRIDGE_START
    @Override
    public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
        HgtWebDialog.show(view, "alert", url, message, null, result);
        return true;
    }

    @Override
    public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
        HgtWebDialog.show(view, "confirm", url, message, null, result);
        return true;
    }

    @Override
    public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, final JsPromptResult result) {
        HgtWebDialog.show(view, "prompt", url, message, defaultValue, result);
        return true;
    }
    // HGT_DIALOG_BRIDGE_END
`

const DIALOG_JAVA = `package com.reactnativecommunity.webview;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.text.InputType;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

public class HgtWebDialog {
    private static int dp(Context context, float value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, context.getResources().getDisplayMetrics()));
    }

    private static GradientDrawable roundBg(Context context, int color, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(context, radiusDp));
        return drawable;
    }

    private static TextView textView(Context context, String text, float sp, int color, boolean bold) {
        TextView view = new TextView(context);
        view.setText(text);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT_BOLD);
        view.setIncludeFontPadding(false);
        return view;
    }

    private static TextView button(Context context, String label, boolean primary, boolean dark) {
        TextView view = textView(context, label, 14, primary ? Color.WHITE : (dark ? Color.parseColor("#F8FAFC") : Color.parseColor("#0F172A")), true);
        view.setGravity(Gravity.CENTER);
        view.setBackground(roundBg(
                context,
                primary ? (dark ? Color.parseColor("#6366F1") : Color.parseColor("#4F46E5")) : (dark ? Color.parseColor("#334155") : Color.parseColor("#F1F5F9")),
                14));
        view.setClickable(true);
        view.setFocusable(true);
        return view;
    }

    private static String subtitleOf(WebView view, String url) {
        String host = "";
        try {
            if (!TextUtils.isEmpty(url)) host = Uri.parse(url).getHost();
        } catch (Exception ignored) {}
        if (TextUtils.isEmpty(host)) host = "";
        return host == null ? "" : host;
    }

    public static void show(
            final WebView view,
            final String kind,
            final String url,
            final String message,
            final String defaultValue,
            final JsResult result) {
        Activity activity = null;
        try {
            if (view instanceof RNCWebView) {
                activity = ((RNCWebView) view).getThemedReactContext().getCurrentActivity();
            }
        } catch (Exception ignored) {}
        if (activity == null) {
            if (result instanceof JsPromptResult) {
                ((JsPromptResult) result).confirm(defaultValue == null ? "" : defaultValue);
            } else {
                result.confirm();
            }
            return;
        }
        final Context context = activity;
        boolean dark = (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;

        int colorCard = dark ? Color.parseColor("#1E293B") : Color.parseColor("#FFFFFF");
        int colorTitle = dark ? Color.parseColor("#F8FAFC") : Color.parseColor("#0F172A");
        int colorMessage = dark ? Color.parseColor("#CBD5E1") : Color.parseColor("#64748B");
        int colorSubtle = dark ? Color.parseColor("#94A3B8") : Color.parseColor("#94A3B8");
        int colorInputBg = dark ? Color.parseColor("#334155") : Color.parseColor("#F1F5F9");
        int colorIconBg = dark ? Color.parseColor("#312E81") : Color.parseColor("#EEF2FF");
        int colorIcon = dark ? Color.parseColor("#C7D2FE") : Color.parseColor("#4F46E5");

        final Dialog dialog = new Dialog(context);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

        FrameLayout root = new FrameLayout(context);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setPadding(dp(context, 24), dp(context, 24), dp(context, 24), dp(context, 24));

        LinearLayout card = new LinearLayout(context);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(context, 22), dp(context, 22), dp(context, 22), dp(context, 22));
        card.setBackground(roundBg(context, colorCard, 26));
        card.setElevation(dp(context, 18));
        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        card.setLayoutParams(cardLp);

        TextView icon = textView(context, "confirm".equals(kind) ? "?" : "i", 24, colorIcon, true);
        icon.setGravity(Gravity.CENTER);
        icon.setBackground(roundBg(context, colorIconBg, 17));
        LinearLayout.LayoutParams iconLp = new LinearLayout.LayoutParams(dp(context, 50), dp(context, 50));
        icon.setLayoutParams(iconLp);
        card.addView(icon);

        String title = "prompt".equals(kind) ? "请输入内容" : ("confirm".equals(kind) ? "请确认操作" : "网页提示");
        TextView titleView = textView(context, title, 17, colorTitle, true);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleLp.topMargin = dp(context, 13);
        titleView.setLayoutParams(titleLp);
        card.addView(titleView);

        String subtitle = subtitleOf(view, url);
        if (!TextUtils.isEmpty(subtitle)) {
            TextView subView = textView(context, subtitle, 11, colorSubtle, false);
            subView.setGravity(Gravity.CENTER);
            subView.setMaxLines(1);
            subView.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            subLp.topMargin = dp(context, 4);
            subView.setLayoutParams(subLp);
            card.addView(subView);
        }

        if (!TextUtils.isEmpty(message)) {
            TextView msgView = textView(context, message, 14, colorMessage, false);
            msgView.setGravity(Gravity.CENTER);
            msgView.setLineSpacing(0, 1.25f);
            LinearLayout.LayoutParams msgLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            msgLp.topMargin = dp(context, 8);
            msgView.setLayoutParams(msgLp);
            card.addView(msgView);
        }

        final boolean isPrompt = "prompt".equals(kind) && result instanceof JsPromptResult;
        final EditText input;
        if (isPrompt) {
            input = new EditText(context);
            input.setSingleLine(true);
            input.setText(defaultValue == null ? "" : defaultValue);
            input.setSelection(input.getText().length());
            input.setInputType(InputType.TYPE_CLASS_TEXT);
            input.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            input.setTextColor(colorTitle);
            input.setHintTextColor(colorSubtle);
            input.setBackground(roundBg(context, colorInputBg, 13));
            input.setPadding(dp(context, 13), dp(context, 11), dp(context, 13), dp(context, 11));
            LinearLayout.LayoutParams inputLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            inputLp.topMargin = dp(context, 14);
            input.setLayoutParams(inputLp);
            card.addView(input);
        } else {
            input = null;
        }

        LinearLayout actions = new LinearLayout(context);
        actions.setOrientation("alert".equals(kind) ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actionsLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        actionsLp.topMargin = dp(context, 18);
        actions.setLayoutParams(actionsLp);

        final boolean[] resolved = { false };

        View.OnClickListener cancelClick = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (resolved[0]) return;
                resolved[0] = true;
                result.cancel();
                dialog.dismiss();
            }
        };
        View.OnClickListener confirmClick = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (resolved[0]) return;
                resolved[0] = true;
                if (isPrompt && input != null) {
                    ((JsPromptResult) result).confirm(input.getText().toString());
                } else {
                    result.confirm();
                }
                dialog.dismiss();
            }
        };

        if ("alert".equals(kind)) {
            TextView ok = button(context, "知道了", true, dark);
            ok.setOnClickListener(confirmClick);
            LinearLayout.LayoutParams okLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(context, 44));
            ok.setLayoutParams(okLp);
            actions.addView(ok);
        } else {
            TextView cancel = button(context, "取消", false, dark);
            cancel.setOnClickListener(cancelClick);
            LinearLayout.LayoutParams cancelLp = new LinearLayout.LayoutParams(0, dp(context, 44), 1f);
            cancelLp.rightMargin = dp(context, 4);
            cancel.setLayoutParams(cancelLp);
            actions.addView(cancel);

            TextView confirm = button(context, "确定", true, dark);
            confirm.setOnClickListener(confirmClick);
            LinearLayout.LayoutParams confirmLp = new LinearLayout.LayoutParams(0, dp(context, 44), 1f);
            confirmLp.leftMargin = dp(context, 4);
            confirm.setLayoutParams(confirmLp);
            actions.addView(confirm);
        }
        card.addView(actions);

        root.addView(card);
        dialog.setContentView(root);
        dialog.setCancelable(true);
        dialog.setCanceledOnTouchOutside(true);
        dialog.setOnCancelListener(d -> {
            if (!resolved[0]) {
                resolved[0] = true;
                result.cancel();
            }
        });
        dialog.setOnDismissListener(d -> {
            if (!resolved[0]) {
                resolved[0] = true;
                result.cancel();
            }
        });

        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams attrs = window.getAttributes();
            attrs.dimAmount = 0.45f;
            window.setAttributes(attrs);
            if (isPrompt) {
                window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
            }
        }
        dialog.show();
        if (isPrompt && input != null) {
            input.requestFocus();
            input.postDelayed(new Runnable() {
                @Override
                public void run() {
                    InputMethodManager imm = (InputMethodManager) context.getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) imm.showSoftInput(input, InputMethodManager.SHOW_IMPLICIT);
                }
            }, 200);
        }
    }
}
`

function stripOldChromePatch(source) {
  return source
    .replace(/\n    \/\/ HGT_DIALOG_BRIDGE_START[\s\S]*?\/\/ HGT_DIALOG_BRIDGE_END\n/g, '')
    .replace(/\nimport android\.webkit\.JavascriptInterface;/g, '')
    .replace(/\nimport android\.webkit\.JsPromptResult;/g, '')
    .replace(/\nimport android\.webkit\.JsResult;/g, '')
    .replace(/\nimport org\.json\.JSONObject;/g, '')
    .replace(/\nimport java\.util\.UUID;/g, '')
    .replace(/\nimport java\.util\.concurrent\.ConcurrentHashMap;/g, '')
}

if (!fs.existsSync(chromeFile) || !fs.existsSync(webViewFile)) {
  console.warn('[patch-webview-dialogs] react-native-webview sources not found; skipped')
  process.exit(0)
}

let chrome = stripOldChromePatch(fs.readFileSync(chromeFile, 'utf8'))
if (!chrome.includes(IMPORT_MARKER)) {
  console.error('[patch-webview-dialogs] import marker missing; skipped')
  process.exit(1)
}
chrome = chrome.replace(IMPORT_MARKER, [IMPORT_MARKER, ...EXTRA_IMPORTS].join('\n'))
const end = chrome.lastIndexOf('}')
chrome = `${chrome.slice(0, end)}${CHROME_METHODS}${chrome.slice(end)}`
fs.writeFileSync(chromeFile, chrome, 'utf8')

let webView = fs.readFileSync(webViewFile, 'utf8')
webView = webView.replace(/\n\s*addJavascriptInterface\(new HgtDialogBridge\(\), "__hgtDialogBridge"\);/, '')
fs.writeFileSync(webViewFile, webView, 'utf8')

if (fs.existsSync(bridgeFile)) fs.rmSync(bridgeFile, { force: true })
fs.writeFileSync(dialogFile, DIALOG_JAVA, 'utf8')
console.log('[patch-webview-dialogs] patched react-native-webview app-style JS dialogs')
