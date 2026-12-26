// Help assistant on every page. The API key and all checks are on the server (scorpion-server
// src/routes/chat.js). Replies are only ever shown as plain text, never as HTML.
// Browsers without popover support do not get the button; the guide has the same answers.
if ("popover" in HTMLElement.prototype) {
  const PROBLEMS = {
    rate_limited:
      "That was a lot of questions. Please wait a minute and try again.",
    busy: "The assistant is busy. Please try again in a minute.",
    bad_question: "Please ask a question of up to 500 characters.",
  };
  const FAILED =
    "I could not get an answer right now. Please try again, or look in the Guide.";

  // Fixed markup: nothing from the visitor or the server goes in here.
  document.body.insertAdjacentHTML(
    "beforeend",
    `<button type="button" class="chat-open btn btn-primary" popovertarget="chat">Ask a question</button>
    <dialog id="chat" class="chat" popover aria-labelledby="chat-title">
      <div class="pass-dialog-head">
        <h2 id="chat-title">InterviewNote help</h2>
        <button type="button" class="dialog-close" popovertarget="chat" popovertargetaction="hide" aria-label="Close">&times;</button>
      </div>
      <div class="chat-log" role="log" aria-label="Questions and answers" tabindex="0">
        <p class="chat-bot">Hi! Ask me about installing, setting up or using InterviewNote. I answer one question at a time and do not remember earlier ones.</p>
      </div>
      <form class="chat-form">
        <label for="chat-question">Your question</label>
        <div>
          <input id="chat-question" type="text" maxlength="500" required autocomplete="off" autofocus aria-describedby="chat-note" />
          <button type="submit" class="btn btn-primary">Send</button>
        </div>
        <p id="chat-note">AI answers can be wrong. Questions go to outside AI services, which may keep them, so leave out personal and payment details. <a href="./privacy.html#browser">Privacy</a> &middot; <a href="./guide.html">Guide</a></p>
      </form>
    </dialog>`,
  );

  const panel = document.getElementById("chat");
  const log = panel.querySelector(".chat-log");
  const form = panel.querySelector("form");
  const input = document.getElementById("chat-question");

  const say = (who, text) => {
    const line = document.createElement("p");
    line.className = who;
    line.textContent = text;
    log.append(line);
    log.scrollTop = log.scrollHeight;
    return line;
  };

  const ask = async (question) => {
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
        signal: AbortSignal.timeout(40000),
      });
      const { answer, error } = await res.json();
      return (res.ok && answer) || PROBLEMS[error] || FAILED;
    } catch (_) {
      return FAILED;
    }
  };

  let waiting = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || waiting) return;
    waiting = true;
    input.value = "";
    say("chat-you", question);
    const pending = say("chat-bot", "Looking that up\u2026");
    const reply = await ask(question);
    pending.remove();
    say("chat-bot", reply);
    waiting = false;
  });
}
