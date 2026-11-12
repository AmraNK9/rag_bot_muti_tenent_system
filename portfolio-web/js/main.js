// =============================================
// PhayayPay — Portfolio Web — main.js
// =============================================

document.addEventListener('DOMContentLoaded', () => {

  // ── Navbar scroll effect ──────────────────
  const navbar = document.getElementById('navbar');
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
  }, { passive: true });

  // ── Mobile menu ───────────────────────────
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobile-menu');
  const mobileClose = document.getElementById('mobile-close');

  hamburger?.addEventListener('click', () => {
    mobileMenu.classList.add('open');
    document.body.style.overflow = 'hidden';
  });

  const closeMobile = () => {
    mobileMenu.classList.remove('open');
    document.body.style.overflow = '';
  };

  mobileClose?.addEventListener('click', closeMobile);
  mobileMenu?.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMobile));

  // ── Scroll reveal ─────────────────────────
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal, .reveal-left, .reveal-right')
    .forEach(el => revealObserver.observe(el));

  // ── Animated counters ─────────────────────
  const counters = document.querySelectorAll('[data-count]');
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        counterObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(el => counterObserver.observe(el));

  function animateCounter(el) {
    const target = parseInt(el.dataset.count, 10);
    const suffix = el.dataset.suffix || '';
    const duration = 1800;
    const start = performance.now();

    function update(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.floor(eased * target) + suffix;
      if (progress < 1) requestAnimationFrame(update);
    }

    requestAnimationFrame(update);
  }

  // ── Typing indicator loop in hero chat ───
  const typingMsg = document.getElementById('typing-msg');
  const chatBody  = document.getElementById('chat-body');

  if (typingMsg && chatBody) {
    const chatMessages = [
      { role: 'user',  text: 'ကျွန်တော့်ဆိုင်ရဲ့ bot ကို ဘယ်လို deploy လုပ်မလဲ?' },
      { role: 'bot',   text: '😊 ဆိုင်တစ်ဆိုင်ကို Bot တစ်ခု configure လုပ်ပြီး Telegram မှာ ချက်ချင်း deploy လုပ်လို့ ရပါတယ်!' },
      { role: 'user',  text: 'Myanmar language support ရှိလား?' },
      { role: 'bot',   text: '🇲🇲 ဟုတ်ကဲ့! Myanmar Smart Chunker ပါဝင်ပြီး မြန်မာဘာသာနဲ့ RAG ပြုလုပ်နိုင်ပါတယ်။' },
    ];

    let msgIdx = 0;

    function addMessage() {
      if (msgIdx >= chatMessages.length) {
        // Reset
        const oldMsgs = chatBody.querySelectorAll('.chat-msg');
        oldMsgs.forEach(m => m.remove());
        msgIdx = 0;
        // bring back initial messages
        addInitialMessages();
        return;
      }

      const msg = chatMessages[msgIdx++];
      const isBot = msg.role === 'bot';

      // Show typing first for bot
      if (isBot) {
        typingMsg.style.display = 'flex';
        typingMsg.style.animation = 'none';
        setTimeout(() => {
          typingMsg.style.display = 'none';
          insertMsg(msg);
          setTimeout(addMessage, 2500);
        }, 1500);
      } else {
        insertMsg(msg);
        setTimeout(addMessage, 1200);
      }
    }

    function insertMsg(msg) {
      const isBot = msg.role === 'bot';
      const div = document.createElement('div');
      div.className = `chat-msg ${isBot ? 'bot' : 'user'}`;
      div.style.animationDelay = '0s';
      div.innerHTML = `
        <div class="msg-avatar ${isBot ? 'bot' : 'user-av'}">${isBot ? '🤖' : 'U'}</div>
        <div class="msg-bubble">${msg.text}</div>
      `;
      chatBody.insertBefore(div, typingMsg);
      chatBody.scrollTop = chatBody.scrollHeight;
    }

    function addInitialMessages() {
      // Already in HTML, just reset
    }

    // Start cycle after 3s
    setTimeout(addMessage, 3500);
  }

  // ── Smooth nav link active state ─────────
  const sections = document.querySelectorAll('section[id]');
  const navLinks  = document.querySelectorAll('.nav-links a');

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        navLinks.forEach(a => {
          a.classList.remove('active');
          if (a.getAttribute('href') === `#${entry.target.id}`) {
            a.classList.add('active');
          }
        });
      }
    });
  }, { threshold: 0.4 });

  sections.forEach(s => sectionObserver.observe(s));

  // ── Cursor glow effect ────────────────────
  const cursor = document.getElementById('cursor-glow');
  if (cursor && window.matchMedia('(hover: hover)').matches) {
    let animId;
    let cx = 0, cy = 0, tx = 0, ty = 0;

    window.addEventListener('mousemove', e => {
      tx = e.clientX; ty = e.clientY;
    }, { passive: true });

    function animCursor() {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      cursor.style.transform = `translate(${cx - 150}px, ${cy - 150}px)`;
      animId = requestAnimationFrame(animCursor);
    }
    animCursor();
  }

});
