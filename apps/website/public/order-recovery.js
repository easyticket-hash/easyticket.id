(() => {
  const form = document.getElementById("recoverOrder");
  const email = document.getElementById("recoverEmail");
  const code = document.getElementById("recoverOtp");
  const orderCode = document.getElementById("recoverOrderCode");
  const send = document.getElementById("recoverSend");
  const panel = document.getElementById("recoverOtpPanel");
  const submit = panel.querySelector("button");
  const status = document.getElementById("recoverStatus");
  let challengeId = "";
  let requestedEmail = "";
  let resendAfter = 0;

  function message(text, tone = "") {
    status.textContent = text;
    status.className = tone;
  }

  async function post(path, payload) {
    const response = await fetch("/api/checkout/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Coba lagi.");
    return data;
  }

  send.addEventListener("click", async () => {
    if (!email.reportValidity() || Date.now() < resendAfter) return;
    send.disabled = true;
    const value = email.value.trim().toLowerCase();
    message("Mengirim kode…");
    try {
      const result = await post("verification/send", { email: value });
      challengeId = result.challengeId;
      requestedEmail = value;
      panel.hidden = false;
      code.required = true;
      code.value = "";
      code.removeAttribute("aria-invalid");
      resendAfter = Date.now() + 60000;
      send.textContent = "Kirim ulang dalam 60 detik";
      setTimeout(() => {
        send.disabled = false;
        send.textContent = "Kirim ulang kode";
      }, 60000);
      message("Kode dikirim. Periksa Inbox atau Spam.");
    } catch (error) {
      message(error.message, "error");
      send.disabled = false;
    }
  });

  code.addEventListener("input", () => code.removeAttribute("aria-invalid"));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!challengeId || requestedEmail !== email.value.trim().toLowerCase()) {
      message("Kirim kode OTP ke email pemesan terlebih dahulu.", "error");
      return;
    }
    submit.disabled = true;
    send.disabled = true;
    message("Memeriksa kode…");
    let verified = false;
    try {
      const result = await post("verification/confirm", { email: requestedEmail, challengeId, code: code.value });
      verified = true;
      message("Email terverifikasi ✓. Membuka pesanan…", "verified");
      const order = await post("recover", { email: requestedEmail, orderCode: orderCode.value, verificationToken: result.verificationToken });
      location.assign(order.url);
    } catch (error) {
      message(error.message, "error");
      if (verified) challengeId = "";
      else code.setAttribute("aria-invalid", "true");
    } finally {
      submit.disabled = false;
      send.disabled = Date.now() < resendAfter;
    }
  });
})();
