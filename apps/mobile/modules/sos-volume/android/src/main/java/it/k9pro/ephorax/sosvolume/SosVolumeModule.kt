// D-69 (Andrea 04/12/2026): SOS con 4 pressioni dei tasti del volume, anche a schermo spento, durante il turno.
// Android passa i tasti del volume alla MediaSession attiva in riproduzione: a schermo spento è l'unico modo, senza
// servizio di accessibilità, di riceverli. Questa sessione non suona niente: ha un volume "remoto" che riceve le pressioni
// e le manda al JS (onPress); con lo schermo acceso le inoltra anche al volume normale, così i tasti fanno il loro solito
// lavoro. Il processo resta vivo grazie al servizio SOS in primo piano (S-7). Il conteggio delle pressioni è nel JS
// (src/sos/volume.ts).
package it.k9pro.ephorax.sosvolume

import android.content.Context
import android.media.AudioManager
import android.media.VolumeProvider
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SosVolumeModule : Module() {
  private var session: MediaSession? = null
  private val main = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("SosVolume")
    Events("onPress")

    Function("start") { main.post { startSession() } }
    Function("stop") { main.post { stopSession() } }

    OnDestroy { main.post { stopSession() } }
  }

  private fun startSession() {
    if (session != null) return
    val ctx = appContext.reactContext ?: return
    val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val power = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    val s = MediaSession(ctx, "ephorax-sos")
    val provider = object : VolumeProvider(VOLUME_CONTROL_RELATIVE, 100, 50) {
      override fun onAdjustVolume(direction: Int) {
        if (direction == 0) return
        sendEvent("onPress", bundleOf("direction" to direction, "interactive" to power.isInteractive))
        // schermo acceso: il tasto regola il volume come sempre
        if (power.isInteractive) {
          audio.adjustSuggestedStreamVolume(
            if (direction > 0) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER,
            AudioManager.USE_DEFAULT_STREAM_TYPE,
            AudioManager.FLAG_SHOW_UI
          )
        }
      }
    }
    s.setPlaybackToRemote(provider)
    s.setPlaybackState(PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, 0, 1f).build())
    s.isActive = true
    session = s
  }

  private fun stopSession() {
    session?.let {
      it.isActive = false
      it.release()
    }
    session = null
  }
}
