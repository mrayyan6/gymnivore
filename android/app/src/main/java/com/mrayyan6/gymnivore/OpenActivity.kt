package com.mrayyan6.gymnivore

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsService
import androidx.browser.customtabs.CustomTabsServiceConnection
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import kotlin.concurrent.thread

/** Opens the site full screen as a Trusted Web Activity, with the login and data of the phone's browser. */
open class OpenActivity : Activity() {
    private var connection: CustomTabsServiceConnection? = null
    private var opened = false
    private val site: Uri by lazy { page(Uri.parse(getString(R.string.site))) }

    /** The page to open */
    protected open fun page(site: Uri): Uri = site

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sendBroadcast(GymWidget.refreshIntent(this))
        ReminderReceiver.schedule(this)
        HealthJob.schedule(this)
        // Health Connect answers an app that is on the screen, so this is the moment that always works.
        val app = applicationContext
        thread(name = "health") { HealthSync.run(app, force = true) }
        // Android made this screen again after the user came back from the site, for example after a rotation.
        if (savedInstanceState?.getBoolean(OPENED) == true) return finish()
        // Once, before the site covers this app, because Android asks for the permission here.
        if (savedInstanceState == null && !ReminderStore(this).seen && Store(this).hasToken) {
            startActivity(Intent(this, ReminderActivity::class.java).putExtra(ReminderActivity.THEN_OPEN, true))
            return finish()
        }
        val browser = trustedBrowser() ?: return openInBrowser()
        val waiting = object : CustomTabsServiceConnection() {
            override fun onCustomTabsServiceConnected(name: ComponentName, client: CustomTabsClient) = openTrusted(client)
            override fun onServiceDisconnected(name: ComponentName) = Unit
        }
        connection = waiting
        if (!CustomTabsClient.bindCustomTabsService(this, browser, waiting)) openInBrowser()
    }

    /** Runs when the user comes back from the site. This empty screen then has no use. */
    override fun onRestart() {
        super.onRestart()
        if (!opened) return
        sendBroadcast(GymWidget.refreshIntent(this))
        finish()
    }

    override fun onSaveInstanceState(state: Bundle) {
        super.onSaveInstanceState(state)
        state.putBoolean(OPENED, opened)
    }

    override fun onDestroy() {
        connection?.let(::unbindService)
        connection = null
        super.onDestroy()
    }

    private fun openTrusted(client: CustomTabsClient) {
        if (opened || isFinishing) return
        client.warmup(0)
        val session = client.newSession(null) ?: return openInBrowser()
        val colours = CustomTabColorSchemeParams.Builder().setToolbarColor(getColor(R.color.bg)).setNavigationBarColor(getColor(R.color.bg)).build()
        try {
            TrustedWebActivityIntentBuilder(site).setDefaultColorSchemeParams(colours).build(session).launchTrustedWebActivity(this)
            opened = true
        } catch (_: ActivityNotFoundException) {
            openInBrowser()
        }
    }

    private fun openInBrowser() {
        if (opened) return
        opened = true
        try {
            startActivity(Intent(Intent.ACTION_VIEW, site).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show()
        }
        finish()
    }

    /** The default browser when it can do this, otherwise Chrome, otherwise any other one. */
    private fun trustedBrowser(): String? {
        val service = Intent(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION).addCategory(CustomTabsService.TRUSTED_WEB_ACTIVITY_CATEGORY)
        val able = packageManager.queryIntentServices(service, 0).map { it.serviceInfo.packageName }
        val usual = packageManager.resolveActivity(Intent(Intent.ACTION_VIEW, site).addCategory(Intent.CATEGORY_BROWSABLE), 0)?.activityInfo?.packageName
        return able.firstOrNull { it == usual } ?: able.firstOrNull { it == CHROME } ?: able.firstOrNull()
    }

    private companion object {
        const val OPENED = "opened"
        const val CHROME = "com.android.chrome"
    }
}
