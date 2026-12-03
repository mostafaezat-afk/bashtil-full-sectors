(() => {
  const params = new URLSearchParams(location.search);
  const forced = window.FORCE_VIEW_MODE || params.get("mode");
  const isMobileDefault = window.innerWidth <= 900;
  let currentMode = forced === "mobile" || forced === "laptop" ? forced : (isMobileDefault ? "mobile" : "laptop");

  function setMobileTab(tab) {
    document.body.setAttribute("data-mobile-tab", tab);
    document.querySelectorAll(".m-tab").forEach((b) => b.classList.toggle("active", b.dataset.mtab === tab));
    if (tab === "map" && window.__bashtilApp) {
      setTimeout(() => window.__bashtilApp.invalidateAndRefit(), 60);
    }
  }

  function applyMode(mode) {
    currentMode = mode;
    document.body.classList.toggle("mode-mobile", mode === "mobile");
    document.body.classList.toggle("mode-laptop", mode === "laptop");
    const btn = document.getElementById("btnViewModeToggle");
    if (btn) {
      btn.textContent = mode === "mobile" ? "💻 نسخة اللاب توب" : "📱 نسخة الموبايل";
    }
    if (mode === "mobile") {
      if (!document.body.getAttribute("data-mobile-tab")) setMobileTab("map");
    }
    if (window.__bashtilApp) {
      setTimeout(() => window.__bashtilApp.invalidateAndRefit(), 70);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyMode(currentMode);

    const toggleBtn = document.getElementById("btnViewModeToggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        if (window.FORCE_VIEW_MODE === "mobile") {
          location.href = "laptop.html";
        } else if (window.FORCE_VIEW_MODE === "laptop") {
          location.href = "mobile.html";
        } else {
          applyMode(currentMode === "mobile" ? "laptop" : "mobile");
        }
      });
    }

    document.querySelectorAll(".m-tab").forEach((b) => {
      b.addEventListener("click", () => setMobileTab(b.dataset.mtab));
    });

    const btnMsb = document.getElementById("btnMsbDetails");
    if (btnMsb) btnMsb.addEventListener("click", () => setMobileTab("list"));

    const btnShowMap = document.getElementById("btnShowMapMobile");
    if (btnShowMap) btnShowMap.addEventListener("click", () => setMobileTab("map"));
  });
})();
