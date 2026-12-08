try {
  var meta = document.querySelector('meta[name="color-scheme"]');
  var stored = localStorage.getItem("color-scheme");
  meta.content = stored === "light" || stored === "dark" ? stored : "light dark";
} catch (error) {
  /* Lagring kan være stengt. Da følger vi systemet. */
}
