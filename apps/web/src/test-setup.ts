import "@testing-library/jest-dom/vitest";

// jsdom does not implement the native dialog top-layer methods. Model the
// observable open/close state used by the component tests without changing
// production browser behavior.
if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}
