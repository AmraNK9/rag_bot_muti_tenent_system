// =============================================
// PhayayPay (ဖြေပေး) — Portfolio Web — main.js
// =============================================

document.addEventListener('DOMContentLoaded', () => {
  // ── Navbar scroll shadow ───────────────────
  const navbar = document.getElementById('navbar');
  if (navbar) {
    window.addEventListener(
      'scroll',
      () => {
        navbar.classList.toggle('scrolled', window.scrollY > 24);
      },
      { passive: true }
    );
  }

  // ── Mobile navigation drawer ───────────────
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobile-menu');
  const mobileClose = document.getElementById('mobile-close');

  const openMobileMenu = () => {
    if (!mobileMenu) return;
    mobileMenu.hidden = false;
    document.body.style.overflow = 'hidden';
    hamburger?.setAttribute('aria-expanded', 'true');
  };

  const closeMobileMenu = () => {
    if (!mobileMenu) return;
    mobileMenu.hidden = true;
    document.body.style.overflow = '';
    hamburger?.setAttribute('aria-expanded', 'false');
  };

  hamburger?.addEventListener('click', openMobileMenu);
  mobileClose?.addEventListener('click', closeMobileMenu);
  mobileMenu?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMobileMenu);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileMenu && !mobileMenu.hidden) {
      closeMobileMenu();
    }
  });

  // ── Subtle scroll reveal ───────────────────
  const revealItems = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' }
    );
    revealItems.forEach((el) => revealObserver.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add('visible'));
  }

  // ── Active nav link highlight ──────────────
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.nav-links a');
  if (sections.length && navLinks.length && 'IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => {
            const isMatch = link.getAttribute('href') === `#${entry.target.id}`;
            link.classList.toggle('active', isMatch);
          });
        });
      },
      { threshold: 0.35 }
    );
    sections.forEach((section) => sectionObserver.observe(section));
  }

  // ── Interactive Hero Inbox Scenario Switcher ──
  const scenarios = [
    {
      customer: 'မင်္ဂလာပါ၊ iPhone 15 Pro 256GB လက်ကျန်ရှိသေးလားဗျ။ ဈေးဘယ်လောက်လဲ။',
      replyLabel: 'PhayayPay · Knowledge Base မှ ဖြေကြားသည်',
      reply:
        'မင်္ဂလာပါရှင့်။ iPhone 15 Pro (256GB) လက်ကျန်ရှိပါတယ်ရှင့်။ လက်ရှိဈေးနှုန်းမှာ ၄,၂၅၀,၀၀၀ ကျပ် ဖြစ်ပြီး ရန်ကုန်မြို့တွင်း နေ့ချင်းပို့ပေးပါတယ်။ မှာယူလိုပါက အမည်နှင့် ဖုန်းနံပါတ် ပေးထားနိုင်ပါတယ်ရှင့်။',
      source: 'အကိုးအကား: ကုန်ပစ္စည်းစာရင်း & ဈေးနှုန်းဇယား',
    },
    {
      customer: 'နယ်မြို့တွေကို ဘယ်နှစ်ရက်နဲ့ ပို့ပေးလဲခင်ဗျာ။ ငွေဘယ်လိုလွှဲရမလဲ။',
      replyLabel: 'PhayayPay · FAQ စာရွက်စာတမ်းမှ ဖြေကြားသည်',
      reply:
        'မင်္ဂလာပါရှင့်။ နယ်မြို့များသို့ ကားဂိတ်မှတစ်ဆင့် ၁ ရက်မှ ၃ ရက်အတွင်း ပို့ဆောင်ပေးပါတယ်။ ငွေပေးချေမှုအတွက် KBZPay နှင့် WavePay များဖြင့် ကြိုတင်ငွေလွှဲပေးချေနိုင်ပါတယ်ရှင့်။',
      source: 'အကိုးအကား: ပို့ဆောင်ရေးနှင့် ငွေပေးချေမှုလမ်းညွှန်',
    },
    {
      customer: 'ကုမ္ပဏီအတွက် အလုံး ၂၀ ကျော် မှာချင်လို့ ဈေးညှိချင်ပါတယ်။',
      replyLabel: 'Admin Dashboard · ဝန်ထမ်းမှ တိုက်ရိုက်ဖြေကြားသည်',
      reply:
        'မင်္ဂလာပါခင်ဗျာ။ Corporate အော်ဒါအတွက် ကျွန်တော်တို့ အရောင်းတာဝန်ခံမှ တိုက်ရိုက် ဝင်ရောက်ဆွေးနွေးပေးပါမယ်။ လိုအပ်သည့် Model နှင့် Quotation ပို့ပေးမည့် Email လိပ်စာလေး ပြောပြပေးပါခင်ဗျာ။',
      source: 'အခြေအနေ: Human Takeover Mode ဖွင့်ထားသည်',
    },
  ];

  const tabs = document.querySelectorAll('.preview-tab');
  const messagesEl = document.getElementById('preview-messages');
  const sourceTextEl = document.getElementById('preview-source-text');

  const renderScenario = (idx) => {
    const item = scenarios[idx];
    if (!item || !messagesEl) return;

    messagesEl.replaceChildren();

    const createMsgRow = (roleClass, roleText, bodyText) => {
      const row = document.createElement('div');
      row.className = `msg-row ${roleClass}`;

      const role = document.createElement('div');
      role.className = 'msg-role';
      role.textContent = roleText;

      const card = document.createElement('div');
      card.className = 'msg-card';
      card.textContent = bodyText;

      row.append(role, card);
      return row;
    };

    messagesEl.append(
      createMsgRow('customer', 'Customer', item.customer),
      createMsgRow('business', item.replyLabel, item.reply)
    );

    if (sourceTextEl) {
      sourceTextEl.textContent = item.source;
    }

    tabs.forEach((tab, tabIdx) => {
      const active = tabIdx === idx;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const idx = Number(tab.getAttribute('data-scenario'));
      if (!Number.isNaN(idx)) {
        renderScenario(idx);
      }
    });
  });
});
