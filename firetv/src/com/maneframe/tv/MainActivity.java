package com.maneframe.tv;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;

/** ManeFrame for Fire TV / Android TV: a full-screen WebView on the 10-foot web UI. No data leaves the device except what the website itself loads. */
public class MainActivity extends Activity {
    // Set at build time by build.sh (-DBASE_URL replaced via BuildConfigUrl.java generation).
    static final String START = BuildUrl.START;
    private WebView web;
    private FrameLayout root;
    private View customView;
    private WebChromeClient.CustomViewCallback customCb;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this); root.setBackgroundColor(Color.parseColor("#07101f")); setContentView(root);
        web = new WebView(this); web.setBackgroundColor(Color.parseColor("#07101f"));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(false); s.setUseWideViewPort(true); s.setBuiltInZoomControls(false); s.setSupportZoom(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " ManeFrameTV/1 FireTV");
        web.setFocusable(true); web.setFocusableInTouchMode(true); web.requestFocus();
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl(); String h = u.getHost() == null ? "" : u.getHost();
                if (u.toString().startsWith(BuildUrl.ORIGIN)) return false;
                // Stay inside the app for the video and ad hosts the site itself embeds; ignore everything else (no outside browser on a TV).
                return !(h.endsWith("archive.org") || h.endsWith("youtube.com") || h.endsWith("youtube-nocookie.com") || h.endsWith("googlevideo.com") || h.endsWith("doubleclick.net") || h.endsWith("googlesyndication.com") || h.endsWith("imasdk.googleapis.com") || h.endsWith("gstatic.com") || h.endsWith("googleapis.com"));
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadData(errorPage(), "text/html", "utf-8");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View v, CustomViewCallback cb) { if (customView != null) { cb.onCustomViewHidden(); return; } customView = v; customCb = cb; root.addView(v, new FrameLayout.LayoutParams(-1, -1)); web.setVisibility(View.GONE); }
            @Override public void onHideCustomView() { if (customView == null) return; root.removeView(customView); customView = null; if (customCb != null) customCb.onCustomViewHidden(); web.setVisibility(View.VISIBLE); web.requestFocus(); }
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
        });
        immersive();
        if (b != null) web.restoreState(b); else web.loadUrl(START);
    }

    private String errorPage() {
        return "<html><body style='background:#07101f;color:#f2e6bd;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center'><div><h1>ManeFrame can't reach the network</h1><p style='font-size:28px;color:#c9d3e6'>Check your Wi-Fi, then press OK to try again.</p><button autofocus onclick=\"location.href='" + START + "'\" style='font-size:30px;padding:16px 40px;border-radius:14px;background:#e0b94a;border:0'>Try again</button></div></body></html>";
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) immersive(); }
    @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { root.removeAllViews(); web.destroy(); super.onDestroy(); }

    /** Back: leave a custom (fullscreen) view, else let the web UI go back (menus, pages), else exit the app. */
    @Override public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            if (customView != null) { web.getWebChromeClient().onHideCustomView(); return true; }
            web.evaluateJavascript("(function(){try{return window.mfBack?String(window.mfBack()):'false'}catch(e){return 'false'}})()", v -> { if (v == null || !v.contains("true")) finish(); });
            return true;
        }
        // Remote media keys: hand to the page, which maps them (mute/pause, channel up/down, seek, chat).
        String k = null;
        switch (code) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_MEDIA_PLAY: case KeyEvent.KEYCODE_MEDIA_PAUSE: k = "MediaPlayPause"; break;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: k = "MediaFastForward"; break;
            case KeyEvent.KEYCODE_MEDIA_REWIND: k = "MediaRewind"; break;
            case KeyEvent.KEYCODE_MEDIA_NEXT: case KeyEvent.KEYCODE_CHANNEL_UP: k = "ChannelUp"; break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: case KeyEvent.KEYCODE_CHANNEL_DOWN: k = "ChannelDown"; break;
            case KeyEvent.KEYCODE_MENU: k = "ContextMenu"; break;
        }
        if (k != null) { web.evaluateJavascript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'" + k + "',bubbles:true}))", null); return true; }
        return super.onKeyDown(code, e);
    }
}
