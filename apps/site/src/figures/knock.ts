const KNOCK = /(k?noc?k) ?(k?noc?k)$/;

/** Whether the last keys typed say "nok nok". */
export const isKnock = (typed: string) => KNOCK.test(typed.toLowerCase());

export function startKnock(onKnock: () => void) {
  let typed = "";
  document.addEventListener("keydown", ({ key, target }) => {
    if (key.length !== 1 || (target instanceof Element && target.closest("input, textarea")))
      return;
    typed = (typed + key).slice(-12);
    if (!isKnock(typed)) return;
    typed = "";
    onKnock();
  });
  console.log("Nok nok. Who's there?\nThe code's here: https://github.com/Kno-Studio/nok");
}
