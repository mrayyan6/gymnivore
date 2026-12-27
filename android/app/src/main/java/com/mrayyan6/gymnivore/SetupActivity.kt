package com.mrayyan6.gymnivore

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import kotlin.concurrent.thread

/** Opens when the widget is added. The token is pasted here once. */
class SetupActivity : Activity() {
    private val widgetId by lazy { intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) }
    private val store by lazy { Store(this) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Leaving with the back button must not add an empty widget.
        setResult(RESULT_CANCELED, result())
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        setContentView(R.layout.setup)
        keepClearOfBars(findViewById(R.id.root))
        findViewById<View>(R.id.keep).visibility = if (store.hasToken) View.VISIBLE else View.GONE
        findViewById<Button>(R.id.save).setOnClickListener { save() }
        findViewById<Button>(R.id.cancel).setOnClickListener { finish() }
        findViewById<EditText>(R.id.token).setOnEditorActionListener { _, action, _ -> if (action == EditorInfo.IME_ACTION_DONE) { save(); true } else false }
    }

    private fun save() {
        val typed = findViewById<EditText>(R.id.token).text.toString()
        if (typed.isBlank() && store.hasToken) return test()
        val token = Token.clean(typed) ?: return problem(getString(R.string.setup_wrong))
        if (!store.saveToken(token)) return problem(getString(R.string.setup_failed))
        test()
    }

    /** Tries the token while this screen is open, so a problem shows here and not as an empty widget. */
    private fun test() {
        val button = findViewById<Button>(R.id.save)
        button.isEnabled = false
        button.setText(R.string.setup_testing)
        findViewById<View>(R.id.problem).visibility = View.GONE
        thread(name = "setup") {
            val answer = FetchJob.fetch(applicationContext)
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                button.isEnabled = true
                button.setText(R.string.setup_save)
                when (answer) {
                    is Server.Answer.Good -> done()
                    Server.Answer.Refused -> problem(getString(R.string.setup_refused))
                    is Server.Answer.Unreachable -> problem(getString(R.string.setup_unreachable, answer.why))
                    null -> problem(getString(R.string.setup_failed))
                }
            }
        }
    }

    private fun problem(text: String) = findViewById<TextView>(R.id.problem).run { this.text = text; visibility = View.VISIBLE }

    /** Android does not send the first update when a widget has a setup screen, so this does it. */
    private fun done() {
        GymWidget.drawAll(this)
        setResult(RESULT_OK, result())
        finish()
    }

    private fun result() = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)

    companion object {
        fun keepClearOfBars(root: View) = root.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val safe = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout())
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            } else {
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
    }
}
