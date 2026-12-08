// D-69 (Andrea 04/12/2026): SOS con 4 pressioni dei tasti del volume a schermo spento, durante il turno (D-74).
// A schermo spento Android manda i tasti del volume solo alla MediaSession "in riproduzione" (senza servizio di
// accessibilità non c'è altro modo). Una sessione con volume remoto non va bene: da Android 13 riceve i tasti solo se ha
// anche un instradamento media vero (cast), quindi la sessione è locale e i tasti cambiano il volume multimediale, che non
// suona niente; la pressione si riconosce dal cambio del volume, letto ogni 80 ms a schermo spento (l'avviso
// VOLUME_CHANGED_ACTION da Android 14 arriva alle app in secondo piano con mezzo secondo di ritardo e solo l'ultimo
// valore: con pressioni rapide su e giù se ne perdono). Per sentire anche le pressioni a volume massimo o minimo, a
// schermo spento il volume multimediale si porta a metà e ci si rimette dopo ogni pressione; alla riaccensione dello
// schermo torna quello di prima. Se sta suonando musica di un'altra app i tasti restano suoi e il
// volume non si tocca. Con lo schermo acceso la sessione è spenta: i tasti fanno il loro solito lavoro.
// Il processo resta vivo grazie al servizio SOS in primo piano (S-7). Il conteggio delle pressioni è nel JS
// (src/sos/volumeCount.ts).
package it.k9pro.ephorax.sosvolume

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val POLL_MS = 80L // una pressione dura più di 80 ms: nessuna si perde

class SosVolumeModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var session: MediaSession? = null
  private var receiver: BroadcastReceiver? = null
  private var audio: AudioManager? = null
  private var saved: Int? = null // volume multimediale da rimettere alla riaccensione dello schermo
  private var mid = 0
  private var last = 0 // volume multimediale alla lettura precedente
  private val poll = object : Runnable {
    override fun run() {
      check()
      main.postDelayed(this, POLL_MS)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("SosVolume")
    Events("onPress")

    Function("start") { main.post { start() } }
    Function("stop") { main.post { stop() } }

    OnDestroy { main.post { stop() } }
  }

  private fun start() {
    if (receiver != null) return
    val ctx = appContext.reactContext ?: return
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    audio = am
    mid = (am.getStreamMaxVolume(AudioManager.STREAM_MUSIC) + 1) / 2
    val s = MediaSession(ctx, "ephorax-sos")
    s.setPlaybackToLocal(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
    s.setPlaybackState(PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, 0, 1f).build())
    session = s
    val r = object : BroadcastReceiver() {
      override fun onReceive(c: Context, i: Intent) {
        when (i.action) {
          Intent.ACTION_SCREEN_OFF -> screenOff()
          Intent.ACTION_SCREEN_ON -> screenOn()
        }
      }
    }
    val f = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_SCREEN_ON)
    }
    if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(r, f, Context.RECEIVER_NOT_EXPORTED) else ctx.registerReceiver(r, f)
    receiver = r
    val power = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    if (!power.isInteractive) screenOff()
  }

  private fun screenOff() {
    val am = audio ?: return
    session?.isActive = true
    if (!am.isMusicActive) {
      if (saved == null) saved = am.getStreamVolume(AudioManager.STREAM_MUSIC)
      am.setStreamVolume(AudioManager.STREAM_MUSIC, mid, 0)
    }
    last = am.getStreamVolume(AudioManager.STREAM_MUSIC)
    main.removeCallbacks(poll)
    main.postDelayed(poll, POLL_MS)
  }

  private fun screenOn() {
    main.removeCallbacks(poll)
    session?.isActive = false
    restore()
  }

  private fun restore() {
    val am = audio ?: return
    saved?.let { if (!am.isMusicActive) am.setStreamVolume(AudioManager.STREAM_MUSIC, it, 0) }
    saved = null
  }

  private fun check() {
    if (session?.isActive != true) return
    val am = audio ?: return
    val value = am.getStreamVolume(AudioManager.STREAM_MUSIC)
    if (value == last) return
    val dir = if (value > last) 1 else -1
    // più passi tra due letture (tasto tenuto premuto): una pressione per passo
    repeat(Math.abs(value - last)) { sendEvent("onPress", bundleOf("direction" to dir)) }
    if (!am.isMusicActive) am.setStreamVolume(AudioManager.STREAM_MUSIC, mid, 0)
    last = am.getStreamVolume(AudioManager.STREAM_MUSIC)
  }

  private fun stop() {
    main.removeCallbacks(poll)
    val ctx = appContext.reactContext
    receiver?.let { r -> ctx?.let { runCatching { it.unregisterReceiver(r) } } }
    receiver = null
    restore()
    session?.let {
      it.isActive = false
      it.release()
    }
    session = null
  }
}
