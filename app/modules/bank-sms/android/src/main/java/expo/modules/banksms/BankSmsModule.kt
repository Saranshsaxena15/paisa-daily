package expo.modules.banksms

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.provider.Telephony
import android.app.Activity
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads bank SMS for Paisa Daily.
 *  - readInbox: messages received after a time, newest first.
 *  - onSms event: fires while the app is running, as each new SMS arrives.
 * Nothing is sent anywhere; the JS side parses the text on the phone.
 */
class BankSmsModule : Module() {
  private var receiver: BroadcastReceiver? = null
  private var pendingPay: Promise? = null

  companion object {
    private const val PAY_REQUEST = 4711
  }

  /** What another app shared with Paisa Daily: text, an image, or both. */
  private fun readShare(intent: Intent?): Map<String, Any>? {
    if (intent == null || intent.action != Intent.ACTION_SEND) return null
    val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: ""
    val stream: Uri? = if (Build.VERSION.SDK_INT >= 33) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(Intent.EXTRA_STREAM)
    }
    if (text.isBlank() && stream == null) return null
    return mapOf("text" to text, "image" to (stream?.toString() ?: ""), "type" to (intent.type ?: ""))
  }
  private var observing = false

  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context is not available")

  private fun granted(permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  override fun definition() = ModuleDefinition {
    Name("BankSms")

    Events("onSms", "onPayment", "onShare")

    // Opens a UPI app to pay, and resolves with what that app reports back.
    AsyncFunction("payUpi") { uri: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("NO_ACTIVITY", "The app is not in front", null)
        return@AsyncFunction
      }
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri))
      val chooser = Intent.createChooser(intent, "Pay with")
      pendingPay?.resolve(mapOf("resultCode" to Activity.RESULT_CANCELED, "response" to ""))
      pendingPay = promise
      try {
        activity.startActivityForResult(chooser, PAY_REQUEST)
      } catch (e: Exception) {
        pendingPay = null
        promise.reject("NO_UPI_APP", "No UPI app found", e)
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != PAY_REQUEST) return@OnActivityResult
      val p = pendingPay ?: return@OnActivityResult
      pendingPay = null
      val data = payload.data
      val response = data?.getStringExtra("response")
        ?: data?.getStringExtra("Status")?.let { "Status=$it" }
        ?: ""
      p.resolve(mapOf("resultCode" to payload.resultCode, "response" to response))
    }

    Function("getSharedPayload") {
      readShare(appContext.currentActivity?.intent)
    }

    // Stops the same share from being handled again when the app is reopened.
    Function("clearSharedPayload") {
      appContext.currentActivity?.intent?.let {
        it.action = Intent.ACTION_MAIN
        it.removeExtra(Intent.EXTRA_TEXT)
        it.removeExtra(Intent.EXTRA_STREAM)
      }
    }

    OnNewIntent { intent ->
      readShare(intent)?.let { sendEvent("onShare", bundleOf(*it.map { e -> e.key to e.value }.toTypedArray())) }
    }

    AsyncFunction("readImageText") { uri: String, promise: Promise ->
      try {
        val image = InputImage.fromFilePath(context, Uri.parse(uri))
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
          .process(image)
          .addOnSuccessListener { promise.resolve(it.text) }
          .addOnFailureListener { promise.reject("OCR_FAILED", it.message ?: "Could not read the image", it) }
      } catch (e: Exception) {
        promise.reject("OCR_FAILED", e.message ?: "Could not open the image", e)
      }
    }

    Function("hasPermission") {
      granted(Manifest.permission.READ_SMS)
    }

    AsyncFunction("readInbox") { sinceMs: Double, limit: Int ->
      val out = mutableListOf<Map<String, Any>>()
      if (!granted(Manifest.permission.READ_SMS)) return@AsyncFunction out
      val projection = arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE)
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        "${Telephony.Sms.DATE} > ?",
        arrayOf(sinceMs.toLong().toString()),
        "${Telephony.Sms.DATE} DESC"
      )?.use { c ->
        val iAddress = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
        while (c.moveToNext() && out.size < limit) {
          out.add(
            mapOf(
              "address" to (c.getString(iAddress) ?: ""),
              "body" to (c.getString(iBody) ?: ""),
              "date" to c.getLong(iDate).toDouble()
            )
          )
        }
      }
      out
    }

    Function("hasNotificationAccess") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    Function("openNotificationAccess") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("hasScreenAccess") {
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
      enabled.split(':').any { it.startsWith(context.packageName + "/") }
    }

    Function("openScreenAccess") {
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    AsyncFunction("readAppPayments") { sinceMs: Double ->
      PaymentListenerService.read(context, sinceMs.toLong())
    }

    OnStartObserving("onPayment") {
      PaymentListenerService.onPayment = { m -> sendEvent("onPayment", bundleOf(*m.map { it.key to it.value }.toTypedArray())) }
    }

    OnStopObserving("onPayment") {
      PaymentListenerService.onPayment = null
    }

    // Call after the permission is granted, so a listener added earlier starts receiving.
    Function("restartListener") {
      if (observing) {
        stopReceiver()
        startReceiver()
      }
    }

    OnStartObserving("onSms") {
      observing = true
      startReceiver()
    }

    OnStopObserving("onSms") {
      observing = false
      stopReceiver()
    }

    OnDestroy {
      PaymentListenerService.onPayment = null
      stopReceiver()
    }
  }

  private fun startReceiver() {
    if (receiver != null || !granted(Manifest.permission.RECEIVE_SMS)) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (parts.isEmpty()) return
        val body = parts.joinToString("") { it.messageBody ?: "" }
        val first = parts[0]
        sendEvent(
          "onSms",
          bundleOf(
            "address" to (first.originatingAddress ?: ""),
            "body" to body,
            "date" to System.currentTimeMillis().toDouble()
          )
        )
      }
    }
    ContextCompat.registerReceiver(
      context,
      r,
      IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION),
      ContextCompat.RECEIVER_EXPORTED
    )
    receiver = r
  }

  private fun stopReceiver() {
    val r = receiver ?: return
    try {
      context.unregisterReceiver(r)
    } catch (_: Exception) {
    }
    receiver = null
  }
}
