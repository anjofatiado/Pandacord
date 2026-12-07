package dev.beefers.vendetta.manager.installer.util

import android.util.Log
import androidx.compose.runtime.Stable
import org.lsposed.patch.util.Logger


@Stable
class Logger(
    private val tag: String
): Logger() {


    val logs = mutableListOf<LogEntry>()


    override fun d(msg: String?) {
        log(msg, LogEntry.Level.DEBUG)
        Log.d(tag, msg.toString())
    }


    override fun i(msg: String?) {
        log(msg, LogEntry.Level.INFO)
        Log.i(tag, msg.toString())
    }


    override fun e(msg: String?) {
        log(msg, LogEntry.Level.ERROR)
        Log.e(tag, msg.toString())
    }


    fun e(msg: String?, th: Throwable?) {
        newline()
        e(msg)
        if (th != null) e(th.stackTraceToString().trim())
    }


    private fun log(msg: String?, level: LogEntry.Level) {
        msg?.let {
            msg.split("\n").forEach {
                logs += LogEntry(it, level)
            }
        }
    }


    private fun newline() {
        i("\n")
    }

}