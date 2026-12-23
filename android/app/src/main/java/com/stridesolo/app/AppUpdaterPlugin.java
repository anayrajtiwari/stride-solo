package com.stridesolo.app;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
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
import java.io.File;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private long activeDownloadId = -1L;
    private File activeApkFile = null;
    private BroadcastReceiver downloadReceiver = null;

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

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String url = call.getString("url");
        String fileName = call.getString("fileName", "StrideSolo-update.apk");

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
            request.setTitle("StrideSolo Update");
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
        unregisterReceiverIfNeeded();
        super.handleOnDestroy();
    }
}
