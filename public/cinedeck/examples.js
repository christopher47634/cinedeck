// Sample decks on the landing page. meta.source tells the truth about where each came from:
// "sample" = hand-written to show the player; "gemini" = produced by the live generator.
window.CineDeckExamples = {
  habits: {
    title: "Tiny gains, enormous outcomes", lang: "en", meta: { source: "sample" },
    scenes: [
      { world: "paper", enterWith: "fade", beats: [
        { h: "What does 1% actually buy you?", notes: "Start flat. Let the plain page sit for a second. (Pause.)" }] },
      { world: "swarm", enterWith: "iris", beats: [
        { h: "One day of effort looks like noise.", notes: "A grid of tiny lights. Nothing special yet." },
        { h: "A year of it starts to take a shape.", notes: "The grid folds into a sphere. (Let it settle.)" },
        { h: "Then it starts pulling everything around it.", notes: "The sphere opens into a spiral." }] },
      { world: "bars", enterWith: "flaps", unit: "×", data: [
        { label: "1% worse daily", value: 0.03 }, { label: "Same every day", value: 1 }, { label: "1% better daily", value: 37.8 }],
        beats: [
          { h: "Same 365 days. Three very different years.", sub: "0.99³⁶⁵ ≈ 0.03 · 1.00³⁶⁵ = 1 · 1.01³⁶⁵ ≈ 37.8", notes: "Count the bars up. The red one is the compounding one." }] },
      { world: "city", enterWith: "portal-in", mood: "dusk", beats: [
        { h: "Cities are not built in a day.", notes: "Blocks rise from the centre outward." },
        { h: "They are built every day.", notes: "Pull back. Windows light up." }] },
      { world: "aurora", enterWith: "wash", beats: [
        { h: "Show up small. Show up often.", notes: "Quiet close. (Let the aurora breathe for three seconds.)" }] }
    ]
  },
  ship: {
    title: "Ship before you feel ready", lang: "en", meta: { source: "sample" },
    scenes: [
      { world: "paper", enterWith: "fade", layout: "center", beats: [
        { h: "Your launch plan has a missing slide.", notes: "Deadpan. Let them wonder which slide." }] },
      { world: "monolith", enterWith: "tear", mood: "storm", beats: [
        { h: "The perfect version is a monolith.", notes: "Big, dark, impressive, and nobody can use it." },
        { h: "It looks finished. It ships nothing.", notes: "The beam sweeps across. (Beat.)" }] },
      { world: "dunes", enterWith: "sweep", mood: "dawn", beats: [
        { h: "Real products are a long walk.", notes: "Low glide over the sand." },
        { h: "Every dune you cross is feedback you could not invent.", notes: "Lift the camera to see how far there is to go." }] },
      { world: "ocean", enterWith: "daybreak", beats: [
        { h: "At some point you have to let go of the shore.", notes: "Calm sea, clouds closed." },
        { h: "Ship it. The tide does the rest.", notes: "The clouds break. End here." }] }
    ]
  },
  savings: {
    title: "早一点开始，复利替你跑完后半程", lang: "zh", meta: { source: "sample" },
    scenes: [
      { world: "paper", enterWith: "fade", beats: [
        { h: "一万块钱，放四十年，会变成多少？", notes: "先别给答案。（停两秒。）" }] },
      { world: "bars", enterWith: "line", unit: " 万", data: [
        { label: "10 年", value: 1.97 }, { label: "20 年", value: 3.87 }, { label: "30 年", value: 7.61 }, { label: "40 年", value: 14.97 }],
        beats: [
          { h: "年化 7%，每一段十年都比上一段长得更多。", sub: "1 万 × 1.07ⁿ，按年复利，未计通胀与税费。", notes: "让柱子一根根升起来。最后一根是第一根的七倍多。" }] },
      { world: "swarm", enterWith: "portal-out", beats: [
        { h: "前十年像一盘散沙。", notes: "网格。看不出什么。" },
        { h: "后面它会自己长成形状。", notes: "收成球，再散成旋臂。" }] },
      { world: "ocean", enterWith: "fold", beats: [
        { h: "最好的开始时间，是十年前。", notes: "平静的海。" },
        { h: "第二好的，是今天。", notes: "云开。收尾。" }] }
    ]
  }
};
