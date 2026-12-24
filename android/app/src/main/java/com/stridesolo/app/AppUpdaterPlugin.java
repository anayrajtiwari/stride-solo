package com.stridesolo.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private long activeDownloadId = -1L;
    private File activeApkFile = null;
    private BroadcastReceiver downloadReceiver = null;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(getContext().getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            ret.put("versionCode", code);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to read app version: " + e.getMessage());
        }
    }

    /**
     * Downloads a zipped web bundle in the background, verifies index.html,
     * switches Capacitor's serverBasePath (preserving the exact https://localhost origin
     * so all IndexedDB runs/offline maps and localStorage settings remain intact),
     * and reloads the WebView silently.
     */
    @PluginMethod
    public void applySilentOtaUpdate(PluginCall call) {
        String bundleUrl = call.getString("bundleUrl");
        String bundleHash = call.getString("bundleHash", String.valueOf(System.currentTimeMillis()));

        if (bundleUrl == null || bundleUrl.trim().isEmpty()) {
            call.reject("Missing bundleUrl");
            return;
        }

        final String safeHash = bundleHash.replaceAll("[^a-zA-Z0-9_-]", "");
        final Context ctx = getContext();

        executor.execute(() -> {
            File tempZip = null;
            try {
                File otaRoot = new File(ctx.getFilesDir(), "ota_bundles");
                if (!otaRoot.exists()) otaRoot.mkdirs();

                File targetDir = new File(otaRoot, safeHash);
                if (targetDir.exists()) {
                    deleteRecursively(targetDir);
                }
                if (!targetDir.mkdirs()) {
                    call.reject("Failed to create OTA directory");
                    return;
                }

                tempZip = File.createTempFile("ota_", ".zip", ctx.getCacheDir());

                HttpURLConnection conn = (HttpURLConnection) new URL(bundleUrl).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(20000);
                conn.connect();

                if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                    conn.disconnect();
                    deleteRecursively(targetDir);
                    call.reject("OTA HTTP error " + conn.getResponseCode());
                    return;
                }

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(tempZip)) {
                    byte[] buf = new byte[8192];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                    }
                } finally {
                    conn.disconnect();
                }

                unzipSafely(tempZip, targetDir);

                File indexFile = new File(targetDir, "index.html");
                if (!indexFile.exists() || indexFile.length() == 0) {
                    deleteRecursively(targetDir);
                    call.reject("Invalid OTA bundle: index.html missing");
                    return;
                }

                String finalPath = targetDir.getAbsolutePath();
                SharedPreferences prefs = ctx.getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
                prefs.edit().putString(WebView.CAP_SERVER_PATH, finalPath).apply();

                // Clean up older OTA folders
                File[] children = otaRoot.listFiles();
                if (children != null) {
                    for (File child : children) {
                        if (!child.getName().equals(safeHash)) {
                            deleteRecursively(child);
                        }
                    }
                }

                getActivity().runOnUiThread(() -> {
                    getBridge().setServerBasePath(finalPath);
                    JSObject ret = new JSObject();
                    ret.put("updated", true);
                    ret.put("path", finalPath);
                    call.resolve(ret);
                });
            } catch (Exception e) {
                call.reject("Silent OTA failed: " + e.getMessage());
            } finally {
                if (tempZip != null && tempZip.exists()) {
                    tempZip.delete();
                }
            }
        });
    }

    private void unzipSafely(File zipFile, File destDir) throws Exception {
        String destCanonical = destDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buffer = new byte[8192];
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(destDir, entry.getName());
                String outCanonical = outFile.getCanonicalPath();
                if (!outCanonical.startsWith(destCanonical)) {
                    throw new SecurityException("Blocked invalid zip entry path: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists()) outFile.mkdirs();
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists()) parent.mkdirs();
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int count;
                        while ((count = zis.read(buffer)) != -1) {
                            fos.write(buffer, 0, count);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] list = file.listFiles();
            if (list != null) {
                for (File f : list) deleteRecursively(f);
            }
        }
        file.delete();
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String url = call.getString("url");
        String fileName = call.getString("fileName", "Stride-update.apk");

        if (url == null || url.trim().isEmpty()) {
            call.reject("Missing APK download URL");
            return;
        }

        try {
            Context ctx = getContext();
            File downloadDir = ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (downloadDir == null) {
                call.reject("External download directory unavailable");
                return;
            }
            if (!downloadDir.exists()) {
                downloadDir.mkdirs();
            }

            File targetFile = new File(downloadDir, fileName.replaceAll("[^a-zA-Z0-9._-]", "_"));
            if (targetFile.exists()) {
                targetFile.delete();
            }
            activeApkFile = targetFile;

            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("Stride Update");
            request.setDescription("Downloading " + fileName);
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationUri(Uri.fromFile(targetFile));

            DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                call.reject("DownloadManager unavailable");
                return;
            }

            unregisterReceiverIfNeeded();
            activeDownloadId = dm.enqueue(request);

            downloadReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                    if (completedId == activeDownloadId && activeApkFile != null && activeApkFile.exists()) {
                        launchInstaller(context, activeApkFile);
                        unregisterReceiverIfNeeded();
                    }
                }
            };

            ContextCompat.registerReceiver(
                ctx,
                downloadReceiver,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED
            );

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("downloadId", activeDownloadId);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to start APK download: " + e.getMessage());
        }
    }

    private void launchInstaller(Context context, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        context.startActivity(installIntent);
    }

    private void unregisterReceiverIfNeeded() {
        if (downloadReceiver != null) {
            try {
                getContext().unregisterReceiver(downloadReceiver);
            } catch (Exception ignored) {
            }
            downloadReceiver = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        unregisterReceiverIfNeeded();
        super.handleOnDestroy();
    }
}
