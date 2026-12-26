package com.fatherman.facemap;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Shell around the page in assets/www. The face data stays in the app's private storage.
 * Internet is used for one thing only: reading two public version numbers (see check()). The page itself can't go online.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int OPEN = 1, BIGGEST = 40_000_000;
    private WebView web;
    private ClipboardManager clipboard;
    private File store;
    private boolean ready, opened;     // opened: a file arrived before the page was ready
    private boolean openedOk;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        clipboard = getSystemService(ClipboardManager.class);
        store = new File(getFilesDir(), "face");
        store.mkdirs();
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // which switches are on
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setBackgroundColor(getColor(R.color.page));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new LocalFiles());
        web.addJavascriptInterface(new Phone(), "Phone");
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private static final String DATA_VERSION = "https://raw.githubusercontent.com/stetsibear-creator/face-map/main/data-version.txt";
    private static final String APP_VERSION = "https://api.github.com/repos/stetsibear-creator/face-map/releases/latest";

    /** A plain GET of a fixed address: nothing about the person or the data goes with it. Empty if offline. */
    private static String fetch(String address) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(address).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "FaceMap");
            if (c.getResponseCode() != 200) return "";
            try (InputStream in = c.getInputStream()) {
                return readAll(in);
            }
        } catch (IOException e) {
            return "";
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String version(String text) {
        Matcher m = Pattern.compile("(\\d{1,4})\\.(\\d{1,4})").matcher(text);
        return m.find() ? m.group() : "";
    }

    /** What the page may ask the phone for. */
    private class Phone {
        @JavascriptInterface
        public String get(String name) {
            File f = file(name);
            if (f == null || !f.exists()) return null;
            try (InputStream in = new FileInputStream(f)) {
                return readAll(in);
            } catch (IOException e) {
                return null;
            }
        }

        /** Written next to the old file first, so a full phone or a crash never leaves half a file. */
        @JavascriptInterface
        public boolean put(String name, String text) {
            File f = file(name);
            if (f == null) return false;
            File fresh = new File(store, name + ".new");
            try (FileOutputStream out = new FileOutputStream(fresh)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
            } catch (IOException e) {
                fresh.delete();
                return false;
            }
            return fresh.renameTo(f);
        }

        @JavascriptInterface
        public void del(String name) {
            File f = file(name);
            if (f != null) f.delete();
        }

        @JavascriptInterface
        public void keepOnly(String names) {
            Set<String> keep = new HashSet<>();
            try {
                JSONArray a = new JSONArray(names);
                for (int i = 0; i < a.length(); i++) keep.add(a.getString(i));
            } catch (JSONException e) {
                return;
            }
            File[] all = store.listFiles();
            if (all != null) for (File f : all) if (!keep.contains(f.getName())) f.delete();
        }

        @JavascriptInterface
        public String clip() {
            try {
                ClipData c = clipboard.getPrimaryClip();
                if (c == null || c.getItemCount() == 0) return "";
                CharSequence t = c.getItemAt(0).coerceToText(MainActivity.this);
                return t == null ? "" : t.toString();
            } catch (RuntimeException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void clearClip() {
            try {
                clipboard.clearPrimaryClip();
            } catch (RuntimeException ignored) {
            }
        }

        @JavascriptInterface
        public void open() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                            .addCategory(Intent.CATEGORY_OPENABLE), OPEN);
                } catch (ActivityNotFoundException e) {
                    tellOpened(false);
                }
            });
        }

        /** Looks up the newest data version and app version, then hands both to the page. */
        @JavascriptInterface
        public void check() {
            new Thread(() -> {
                String data = version(fetch(DATA_VERSION));
                String app = "";
                try {
                    app = version(new JSONObject(fetch(APP_VERSION)).optString("name"));
                } catch (JSONException ignored) {
                }
                String call = "window.gotLatest&&gotLatest('" + data + "','" + app + "')";
                runOnUiThread(() -> {
                    if (web != null) web.evaluateJavascript(call, null);
                });
            }).start();
        }

        /** Opens the phone's Security and privacy settings. */
        @JavascriptInterface
        public void security() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, "Open Settings, then Security and privacy", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void full(boolean on) {
            runOnUiThread(() -> {
                WindowInsetsController bars = getWindow().getInsetsController();
                if (bars == null) return;
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if (on) bars.hide(WindowInsets.Type.systemBars());
                else bars.show(WindowInsets.Type.systemBars());
            });
        }
    }

    /** Put beside the version number from here, because index.html is made again from the owner's page. */
    private static final String SECURITY_BUTTON = "(()=>{const v=document.getElementById('ver');"
            + "if(!v||document.getElementById('sec'))return;const b=document.createElement('button');"
            + "b.id='sec';b.textContent='Security';b.style.cssText='font-size:13px;min-height:0;padding:5px 10px;margin:0 8px';"
            + "b.onclick=()=>window.Phone.security();v.after(b)})()";

    private File file(String name) {
        return name != null && name.matches("[A-Za-z0-9_]{1,60}") ? new File(store, name) : null;
    }

    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        byte[] part = new byte[65536];
        for (int n; (n = in.read(part)) > 0; ) {
            all.write(part, 0, n);
            if (all.size() > BIGGEST) throw new IOException("too big");
        }
        return new String(all.toByteArray(), StandardCharsets.UTF_8);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != OPEN || result != RESULT_OK || data == null || data.getData() == null) return;
        Uri picked = data.getData();
        new Thread(() -> {
            boolean ok = false;
            try (InputStream in = getContentResolver().openInputStream(picked)) {
                ok = in != null && new Phone().put("incoming", readAll(in));
            } catch (IOException | RuntimeException ignored) {
            }
            boolean good = ok;
            runOnUiThread(() -> tellOpened(good));
        }).start();
    }

    private void tellOpened(boolean ok) {
        if (ready) web.evaluateJavascript("fileOpened(" + ok + ")", null);
        else {
            opened = true;
            openedOk = ok;
        }
    }

    /** Serves the files packed in the app as if they came from a website. */
    private class LocalFiles extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            // the page never goes online: anything that is not one of the app's own files gets nothing
            if (!HOST.equals(request.getUrl().getHost()))
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
            String path = String.valueOf(request.getUrl().getPath());
            String type = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript"
                    : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
            try {
                return new WebResourceResponse(type, path.endsWith(".woff2") ? null : "utf-8", getAssets().open("www" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            ready = true;
            view.evaluateJavascript(SECURITY_BUTTON, null);
            if (opened) {
                opened = false;
                tellOpened(openedOk);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri to = request.getUrl();
            if (HOST.equals(to.getHost())) return false;
            // the two outside links: the owner's page and the app download, opened by the phone's browser or the Claude app
            if ("https".equals(to.getScheme()) && ("claude.ai".equals(to.getHost()) || "github.com".equals(to.getHost()))) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, to));
                } catch (ActivityNotFoundException ignored) {
                }
            }
            return true;
        }
    }

    /** Coming back from the page where a part was copied: Android only allows reading the clipboard once the app is in front. */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && ready) web.evaluateJavascript("window.cameBack&&cameBack()", null);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.goBack&&goBack())", used -> {
            if (!"true".equals(used)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (ready) web.evaluateJavascript("window.checkNow&&checkNow()", null);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        web = null;
        super.onDestroy();
    }
}
