/**
 * 巧算括号出题（四则 L19）
 * 规格见仓库根目录《巧算括号出题说明.md》v0.9
 * 训练：resetRun({ shuffle:true }) 打乱型序；管理端检验卷保持固定序。
 */
(function (global) {
  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffleInPlace(arr) {
    var i;
    var j;
    var t;
    for (i = arr.length - 1; i > 0; i -= 1) {
      j = randomInt(0, i);
      t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function pick(arr) {
    return arr[randomInt(0, arr.length - 1)];
  }

  var ROUND_S = [];
  (function buildRoundS() {
    var i;
    for (i = 1; i <= 9; i += 1) ROUND_S.push(i * 10);
    for (i = 1; i <= 9; i += 1) ROUND_S.push(i * 100);
  })();

  function isRoundS(n) {
    return ROUND_S.indexOf(n) >= 0;
  }

  var ONES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  var TENS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
  var HUNDS = [100, 200, 300, 400, 500, 600, 700, 800, 900];
  var CLASS_POOLS = { ones: ONES, tens: TENS, hunds: HUNDS };
  var CLASS_KEYS = ["ones", "tens", "hunds"];

  var FRIEND_PAIRS_10 = [
    [2, 5],
    [5, 2],
  ];
  var FRIEND_PAIRS_100 = [
    [4, 25],
    [25, 4],
    [5, 20],
    [20, 5],
    [10, 10],
    [2, 50],
    [50, 2],
  ];

  function pack(typeId, text, answer, extra) {
    var q = {
      a: 0,
      b: 0,
      op: "+",
      text: text,
      answer: answer,
      baseLevelId: "L19",
      typeId: typeId,
    };
    var k;
    if (extra) {
      for (k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) q[k] = extra[k];
      }
    }
    return q;
  }

  function tryN(n, fn) {
    var i;
    var r;
    for (i = 0; i < n; i += 1) {
      r = fn();
      if (r) return r;
    }
    return null;
  }

  // —— A1 a−b−c ——
  function genA1(forcedSlot) {
    var slots = ["a-b", "a-c", "b+c"];
    var slot = forcedSlot || pick(slots);
    return tryN(120, function () {
      var S;
      var a;
      var b;
      var c;
      var ans;
      if (slot === "a-b") {
        S = pick(ROUND_S);
        b = randomInt(1, Math.min(400, 999 - S));
        if (b < 1) return null;
        a = S + b;
        if (a > 999) return null;
        c = randomInt(1, S);
        ans = S - c;
        if (isRoundS(a - c) || isRoundS(b + c)) return null;
      } else if (slot === "a-c") {
        S = pick(ROUND_S);
        c = randomInt(1, Math.min(400, 999 - S));
        a = S + c;
        if (a > 999) return null;
        b = randomInt(1, S);
        ans = S - b;
        if (isRoundS(a - b) || isRoundS(b + c)) return null;
      } else {
        S = pick(ROUND_S);
        b = randomInt(1, S - 1);
        c = S - b;
        if (c < 1) return null;
        a = randomInt(S, Math.min(999, S + 400));
        ans = a - S;
        if (isRoundS(a - b) || isRoundS(a - c)) return null;
      }
      if (a < 0 || b < 0 || c < 0 || ans < 0) return null;
      if (a > 999 || b > 999 || c > 999 || ans > 999) return null;
      return pack("A1", a + " − " + b + " − " + c + " = ?", ans, {
        slot: slot,
        S: S,
        nums: [a, b, c],
      });
    });
  }

  // —— A2 a−b+c ——
  function genA2(forcedSlot) {
    var slots = ["a-b", "a+c", "b-c"];
    var slot = forcedSlot || pick(slots);
    return tryN(120, function () {
      var S;
      var a;
      var b;
      var c;
      var ans;
      if (slot === "a-b") {
        S = pick(ROUND_S);
        b = randomInt(2, Math.min(400, 999 - S));
        a = S + b;
        if (a > 999) return null;
        // c<b：便于 A8 题面 a−(b−c)
        c = randomInt(1, Math.min(b - 1, 200, 999 - S));
        ans = S + c;
        if (ans > 999) return null;
        if (isRoundS(a + c) || isRoundS(b - c)) return null;
      } else if (slot === "a+c") {
        S = pick(ROUND_S.filter(function (x) {
          return x <= 999;
        }));
        a = randomInt(1, S - 1);
        c = S - a;
        if (c < 1) return null;
        var bHi = Math.min(a, S);
        if (bHi <= c) return null;
        b = randomInt(c + 1, bHi);
        ans = S - b;
        if (ans < 0) return null;
        if (isRoundS(a - b) || isRoundS(b - c)) return null;
      } else {
        S = pick(ROUND_S);
        c = randomInt(1, Math.min(200, 900));
        b = S + c;
        if (b > 999) return null;
        a = randomInt(S, Math.min(999, S + 500));
        ans = a - S;
        if (a < b && a - b + c < 0) return null;
        if (a < b) return null;
        if (isRoundS(a - b) || isRoundS(a + c)) return null;
      }
      if (a < b) return null;
      ans = a - b + c;
      if (ans < 0 || ans > 999) return null;
      if (a > 999 || b > 999 || c > 999) return null;
      return pack("A2", a + " − " + b + " + " + c + " = ?", ans, {
        slot: slot,
        S: S,
        nums: [a, b, c],
      });
    });
  }

  // —— A3 a+b−c ——
  function genA3(forcedSlot) {
    var slots = ["a+b", "a-c", "b-c"];
    var slot = forcedSlot || pick(slots);
    return tryN(120, function () {
      var S;
      var a;
      var b;
      var c;
      var ans;
      if (slot === "a+b") {
        S = pick(ROUND_S);
        a = randomInt(1, S - 1);
        b = S - a;
        // c≤b：便于 A6 题面 a+(b−c)；A3 本身亦合法
        c = randomInt(1, Math.min(S, b));
        ans = S - c;
        if (isRoundS(a - c) && a >= c) return null;
        if (b >= c && isRoundS(b - c)) return null;
      } else if (slot === "a-c") {
        S = pick(ROUND_S);
        c = randomInt(1, Math.min(400, 999 - S));
        a = S + c;
        if (a > 999) return null;
        var bMax = Math.min(400, 999 - S);
        if (bMax < c) return null;
        b = randomInt(c, bMax);
        ans = S + b;
        if (ans > 999) return null;
        if (isRoundS(a + b) || (b >= c && isRoundS(b - c))) return null;
      } else {
        S = pick(ROUND_S);
        c = randomInt(1, 200);
        b = S + c;
        if (b > 999) return null;
        a = randomInt(1, Math.min(400, 999 - S));
        ans = a + S;
        if (ans > 999) return null;
        if (isRoundS(a + b) || (a >= c && isRoundS(a - c))) return null;
      }
      ans = a + b - c;
      if (c > a + b || ans < 0 || ans > 999) return null;
      if (a > 999 || b > 999 || c > 999) return null;
      if (slot === "a-c" && a < c) return null;
      if (slot === "b-c" && b < c) return null;
      return pack("A3", a + " + " + b + " − " + c + " = ?", ans, {
        slot: slot,
        S: S,
        nums: [a, b, c],
      });
    });
  }

  // —— A4 a+b+c ——
  function genA4(forcedSlot) {
    var slots = ["a+b", "a+c", "b+c"];
    var slot = forcedSlot || pick(slots);
    return tryN(120, function () {
      var S = pick(ROUND_S);
      var x;
      var y;
      var z;
      var a;
      var b;
      var c;
      var ans;
      x = randomInt(1, S - 1);
      y = S - x;
      z = randomInt(1, Math.min(400, 999 - S));
      if (S + z > 999) return null;
      if (slot === "a+b") {
        a = x;
        b = y;
        c = z;
      } else if (slot === "a+c") {
        a = x;
        c = y;
        b = z;
      } else {
        b = x;
        c = y;
        a = z;
      }
      if (isRoundS(a + b) && slot !== "a+b") return null;
      if (isRoundS(a + c) && slot !== "a+c") return null;
      if (isRoundS(b + c) && slot !== "b+c") return null;
      ans = a + b + c;
      if (ans > 999) return null;
      return pack("A4", a + " + " + b + " + " + c + " = ?", ans, {
        slot: slot,
        S: S,
        nums: [a, b, c],
      });
    });
  }

  function fromA(baseGen, typeId, render) {
    return tryN(80, function () {
      var q = baseGen();
      if (!q || !q.nums) return null;
      var a = q.nums[0];
      var b = q.nums[1];
      var c = q.nums[2];
      return pack(typeId, render(a, b, c), q.answer, {
        slot: q.slot,
        S: q.S,
        nums: [a, b, c],
      });
    });
  }

  /**
   * A5–A8：先均匀抽槽，再槽内重试造数（避免「先造再过滤」导致 b−c 槽独大）。
   * 可去括号后再凑整；不仅锁「括号内先算」。
   */
  function genA5() {
    var slot = pick(["a+b", "a+c", "b+c"]);
    return tryN(120, function () {
      var q = genA4(slot);
      if (!q || !q.nums) return null;
      var a = q.nums[0];
      var b = q.nums[1];
      var c = q.nums[2];
      return pack("A5", a + " + (" + b + " + " + c + ") = ?", q.answer, {
        slot: q.slot,
        S: q.S,
        nums: [a, b, c],
      });
    });
  }
  function genA6() {
    var slot = pick(["a+b", "a-c", "b-c"]);
    return tryN(150, function () {
      var q = genA3(slot);
      if (!q || !q.nums) return null;
      var a = q.nums[0];
      var b = q.nums[1];
      var c = q.nums[2];
      if (b < c) return null;
      return pack("A6", a + " + (" + b + " − " + c + ") = ?", q.answer, {
        slot: q.slot,
        S: q.S,
        nums: [a, b, c],
      });
    });
  }
  function genA7() {
    var slot = pick(["a-b", "a-c", "b+c"]);
    return tryN(120, function () {
      var q = genA1(slot);
      if (!q || !q.nums) return null;
      var a = q.nums[0];
      var b = q.nums[1];
      var c = q.nums[2];
      return pack("A7", a + " − (" + b + " + " + c + ") = ?", q.answer, {
        slot: q.slot,
        S: q.S,
        nums: [a, b, c],
      });
    });
  }
  function genA8() {
    var slot = pick(["a-b", "a+c", "b-c"]);
    return tryN(150, function () {
      var q = genA2(slot);
      if (!q || !q.nums) return null;
      var a = q.nums[0];
      var b = q.nums[1];
      var c = q.nums[2];
      if (b <= c) return null;
      return pack("A8", a + " − (" + b + " − " + c + ") = ?", q.answer, {
        slot: q.slot,
        S: q.S,
        nums: [a, b, c],
      });
    });
  }

  // —— M1 a÷b÷c ——
  function genM1(forcedSlot) {
    var slots = ["a/b", "a/c", "b*c"];
    var slot = forcedSlot || pick(slots);
    return tryN(150, function () {
      var a;
      var b;
      var c;
      var S;
      var P;
      var k;
      var mid;
      var ans;
      if (slot === "a/b") {
        S = pick(ROUND_S.filter(function (x) {
          return x < 100;
        }));
        c = randomInt(2, 10);
        if (S % c !== 0) return null;
        ans = S / c;
        if (ans < 1 || ans > 10) return null;
        b = randomInt(2, 10);
        a = S * b;
        if (b * c === 10 || b * c === 100) return null;
        if (a % c === 0 && isRoundS(a / c)) return null;
      } else if (slot === "a/c") {
        S = pick(ROUND_S.filter(function (x) {
          return x < 100;
        }));
        b = randomInt(2, 10);
        if (S % b !== 0) return null;
        ans = S / b;
        if (ans < 1 || ans > 10) return null;
        c = randomInt(2, 10);
        a = S * c;
        if (b * c === 10 || b * c === 100) return null;
        if (a % b === 0 && isRoundS(a / b)) return null;
      } else {
        P = Math.random() < 0.5 ? 10 : 100;
        if (P === 10) {
          b = 2;
          c = 5;
          if (Math.random() < 0.5) {
            b = 5;
            c = 2;
          }
        } else {
          b = 10;
          c = 10;
        }
        k = randomInt(1, 10);
        a = k * P;
        ans = k;
        mid = a / b;
        if (mid >= 100) return null;
        if (isRoundS(a / b) || isRoundS(a / c)) return null;
      }
      if (a % b !== 0 || (a / b) % c !== 0) return null;
      ans = a / b / c;
      if (ans < 1 || ans > 10 || (a / b) >= 100) return null;
      return pack("M1", a + " ÷ " + b + " ÷ " + c + " = ?", ans, {
        slot: slot,
        nums: [a, b, c],
      });
    });
  }

  // —— M2 a÷b×c：三槽；商≤10；除数相关≤10 ——
  function genM2(forcedSlot) {
    var slots = ["a/b", "b/c", "c/b"];
    var slot = forcedSlot || pick(slots);
    return tryN(150, function () {
      var a;
      var b;
      var c;
      var q;
      var r;
      var ans;
      if (slot === "a/b") {
        // a÷b=q，2≤q≤10；再 ×c；互斥：b 与 c 互不整除
        b = randomInt(2, 10);
        q = randomInt(2, 10);
        a = b * q;
        c = randomInt(2, 10);
        if (b % c === 0 || c % b === 0) return null;
        ans = q * c;
      } else if (slot === "b/c") {
        // b÷c=r，2≤r≤10；巧算 a÷r；互斥：a 不被 b 整除
        c = randomInt(2, 10);
        r = randomInt(2, 10);
        b = c * r;
        if (b > 100) return null;
        a = randomInt(2, 20) * r;
        if (a % b === 0) return null;
        if (c % b === 0) return null;
        ans = a / r;
        if (ans !== Math.floor(ans) || ans < 1) return null;
      } else {
        // c÷b=r，2≤r≤10；a 两位数且不能被 b 整除；巧算 a×(c÷b)=a×r
        b = randomInt(2, 10);
        r = randomInt(2, 10);
        c = b * r;
        if (c > 100) return null;
        a = randomInt(10, 99);
        if (a % b === 0) return null;
        if (b % c === 0) return null;
        ans = a * r;
      }
      if (ans !== Math.floor(ans) || ans < 0 || ans > 999) return null;
      return pack("M2", a + " ÷ " + b + " × " + c + " = ?", ans, {
        slot: slot,
        nums: [a, b, c],
      });
    });
  }

  // —— M3 a×b÷c：q≤10；c≤25；恰一个被乘数是 c 的倍数 ——
  function genM3(forcedSlot) {
    var slots = ["b/c", "a/c"];
    var slot = forcedSlot || pick(slots);
    return tryN(120, function () {
      var a;
      var b;
      var c;
      var q;
      var ans;
      c = randomInt(2, 25);
      q = randomInt(2, 10);
      if (slot === "b/c") {
        b = c * q;
        a = randomInt(2, 20);
        if (a % c === 0) return null;
        ans = a * q;
      } else {
        a = c * q;
        b = randomInt(2, 20);
        if (b % c === 0) return null;
        ans = q * b;
      }
      if ((a * b) % c !== 0) return null;
      ans = (a * b) / c;
      if (ans !== Math.floor(ans) || ans < 0 || ans > 2000) return null;
      return pack("M3", a + " × " + b + " ÷ " + c + " = ?", ans, {
        slot: slot,
        nums: [a, b, c],
      });
    });
  }

  /** 第三因子：两位数，且非 2、非 5 的倍数（逼换序用朋友对） */
  function randomM4Third() {
    var n;
    var i;
    for (i = 0; i < 40; i += 1) {
      n = randomInt(10, 99);
      if (n % 2 === 0 || n % 5 === 0) continue;
      return n;
    }
    return 11;
  }

  // —— M4 a×b×c 朋友数：禁止 a×b 为朋友槽，必须换序 ——
  function genM4(forcedSlot) {
    var slots = ["a*c", "b*c"];
    var slot = forcedSlot && slots.indexOf(forcedSlot) >= 0 ? forcedSlot : pick(slots);
    return tryN(100, function () {
      var P = Math.random() < 0.45 ? 10 : 100;
      var pair = P === 10 ? pick(FRIEND_PAIRS_10) : pick(FRIEND_PAIRS_100);
      var f1 = pair[0];
      var f2 = pair[1];
      var third = randomM4Third();
      var a;
      var b;
      var c;
      if (slot === "a*c") {
        a = f1;
        c = f2;
        b = third;
      } else {
        b = f1;
        c = f2;
        a = third;
      }
      // 左起 a×b 不得已是朋友积；其余非抽中槽亦不成 10/100
      if (a * b === 10 || a * b === 100) return null;
      if (slot !== "a*c" && (a * c === 10 || a * c === 100)) return null;
      if (slot !== "b*c" && (b * c === 10 || b * c === 100)) return null;
      var ans = a * b * c;
      if (ans > 20000) return null;
      return pack("M4", a + " × " + b + " × " + c + " = ?", ans, {
        slot: slot,
        P: P,
        nums: [a, b, c],
      });
    });
  }

  function fromM(baseGen, typeId, render) {
    return tryN(80, function () {
      var q = baseGen();
      if (!q || !q.nums) return null;
      var a = q.nums[0];
      var b = q.nums[1];
      var c = q.nums[2];
      return pack(typeId, render(a, b, c), q.answer, {
        slot: q.slot,
        nums: [a, b, c],
      });
    });
  }

  /**
   * M5 a×(b×c)：与 M4 同数感；朋友对只能是 a×b 或 a×c（须换序/抽括号内一项），
   * 禁止 b×c 已是朋友；第三因子两位且非 2/5 倍。
   */
  function genM5(forcedSlot) {
    var slots = ["a*b", "a*c"];
    var slot = forcedSlot && slots.indexOf(forcedSlot) >= 0 ? forcedSlot : pick(slots);
    return tryN(100, function () {
      var P = Math.random() < 0.45 ? 10 : 100;
      var pair = P === 10 ? pick(FRIEND_PAIRS_10) : pick(FRIEND_PAIRS_100);
      var f1 = pair[0];
      var f2 = pair[1];
      var third = randomM4Third();
      var a;
      var b;
      var c;
      if (slot === "a*b") {
        a = f1;
        b = f2;
        c = third;
      } else {
        a = f1;
        c = f2;
        b = third;
      }
      if (b * c === 10 || b * c === 100) return null;
      if (slot !== "a*b" && (a * b === 10 || a * b === 100)) return null;
      if (slot !== "a*c" && (a * c === 10 || a * c === 100)) return null;
      var ans = a * b * c;
      if (ans > 20000) return null;
      return pack("M5", a + " × (" + b + " × " + c + ") = ?", ans, {
        slot: slot,
        P: P,
        nums: [a, b, c],
      });
    });
  }
  /**
   * M6 a×(b÷c)：b 不能被 c 整除（括号内先÷走不通）；
   * a 能被 c 整除，2≤a/c≤10，c≤25；巧算拆括号 → (a÷c)×b。
   */
  function genM6() {
    return tryN(120, function () {
      var c = randomInt(2, 25);
      var q = randomInt(2, 10);
      var a = c * q;
      var b = randomInt(2, 20);
      if (b % c === 0) return null;
      var ans = q * b;
      if (ans !== Math.floor(ans) || ans < 0 || ans > 2000) return null;
      return pack("M6", a + " × (" + b + " ÷ " + c + ") = ?", ans, {
        slot: "a/c",
        nums: [a, b, c],
      });
    });
  }
  /**
   * M7 a÷(b×c) 逼拆：b×c 不得为整十/整百（括号内先乘不够巧）；
   * 拆后 a÷b 或 a÷c 先得整十 S，再÷另一除数；除数≤10、终商≤10（对齐 M1）。
   */
  function genM7(forcedSlot) {
    var slots = ["a/b", "a/c"];
    var slot = forcedSlot && slots.indexOf(forcedSlot) >= 0 ? forcedSlot : pick(slots);
    return tryN(150, function () {
      var S = pick(
        ROUND_S.filter(function (x) {
          return x < 100;
        })
      );
      var a;
      var b;
      var c;
      var ans;
      var prod;
      if (slot === "a/b") {
        c = randomInt(2, 10);
        if (S % c !== 0) return null;
        ans = S / c;
        if (ans < 1 || ans > 10) return null;
        b = randomInt(2, 10);
        a = S * b;
        prod = b * c;
        if (isRoundS(prod)) return null;
        if (a % c === 0 && isRoundS(a / c)) return null;
      } else {
        b = randomInt(2, 10);
        if (S % b !== 0) return null;
        ans = S / b;
        if (ans < 1 || ans > 10) return null;
        c = randomInt(2, 10);
        a = S * c;
        prod = b * c;
        if (isRoundS(prod)) return null;
        if (a % b === 0 && isRoundS(a / b)) return null;
      }
      if (prod === 0 || a % prod !== 0 || a / prod !== ans) return null;
      return pack("M7", a + " ÷ (" + b + " × " + c + ") = ?", ans, {
        slot: slot,
        S: S,
        nums: [a, b, c],
      });
    });
  }

  /**
   * M8 a÷(b÷c) 逼拆：b 不能被 c 整除。
   * 二槽：a÷b 再×c；或 c÷b 再 a×r（对齐 M2 的 a/b、c/b）。
   */
  function genM8(forcedSlot) {
    var slots = ["a/b", "c/b"];
    var slot = forcedSlot && slots.indexOf(forcedSlot) >= 0 ? forcedSlot : pick(slots);
    return tryN(150, function () {
      var a;
      var b;
      var c;
      var q;
      var r;
      var ans;
      if (slot === "a/b") {
        b = randomInt(2, 10);
        q = randomInt(2, 10);
        a = b * q;
        c = randomInt(2, 10);
        if (b % c === 0) return null;
        if (c % b === 0) return null;
        ans = q * c;
      } else {
        b = randomInt(2, 10);
        r = randomInt(2, 10);
        c = b * r;
        if (c > 100) return null;
        a = randomInt(10, 99);
        if (a % b === 0) return null;
        if (b % c === 0) return null;
        ans = a * r;
      }
      if (ans !== Math.floor(ans) || ans < 0 || ans > 999) return null;
      return pack("M8", a + " ÷ (" + b + " ÷ " + c + ") = ?", ans, {
        slot: slot,
        nums: [a, b, c],
      });
    });
  }

  function isOnes(n) {
    return n >= 1 && n <= 9;
  }
  function isTens(n) {
    return TENS.indexOf(n) >= 0;
  }
  function hasCarryAdd(x, y) {
    return (x % 10) + (y % 10) >= 10;
  }
  function hasBorrowSub(x, y) {
    return x >= y && (x % 10) < (y % 10);
  }

  // —— D1 (a±b)×c ——
  function genD1() {
    return tryN(150, function () {
      var keys = CLASS_KEYS.slice();
      shuffleInPlace(keys);
      var ka = keys[0];
      var kb = keys[1];
      var a = pick(CLASS_POOLS[ka]);
      var b = pick(CLASS_POOLS[kb]);
      var c = randomInt(2, 9);
      var useMinus = Math.random() < 0.5;
      var inner;
      var ans;
      if (useMinus) {
        if (a < b) {
          var t = a;
          a = b;
          b = t;
        }
        if (a === b) return null;
        inner = a - b;
        if (isOnes(inner) || isTens(inner)) return null;
        if (a * c > 1000 || b * c > 1000 || inner * c > 1000) return null;
        ans = inner * c;
        if (ans > 1000) return null;
        return pack("D1", "(" + a + " − " + b + ") × " + c + " = ?", ans, {
          op: "−",
          nums: [a, b, c],
        });
      }
      inner = a + b;
      if (inner > 1000 || a * c > 1000 || b * c > 1000 || inner * c > 1000) return null;
      ans = inner * c;
      if (ans > 1000) return null;
      return pack("D1", "(" + a + " + " + b + ") × " + c + " = ?", ans, {
        op: "+",
        nums: [a, b, c],
      });
    });
  }

  // —— D2 a×c ± b×c ——
  function genD2() {
    return tryN(150, function () {
      var c = randomInt(2, 9);
      var useMinus = Math.random() < 0.5;
      var S;
      var kind = pick(["ones", "tens", "hunds"]);
      if (kind === "ones") S = pick(ONES);
      else if (kind === "tens") S = pick(TENS);
      else S = pick(HUNDS);
      var a;
      var b;
      var ans;
      if (useMinus) {
        a = randomInt(Math.max(S, 10), Math.min(999, S + 400));
        b = a - S;
        if (b < 1 || b > 999) return null;
        if (a * c > 9999 || b * c > 9999) return null;
        ans = S * c;
        return pack("D2", a + " × " + c + " − " + b + " × " + c + " = ?", ans, {
          op: "−",
          S: S,
          nums: [a, b, c],
        });
      }
      a = randomInt(1, Math.min(400, S - 1 > 0 ? S - 1 : 1));
      if (S - a < 1) return null;
      b = S - a;
      if (a > 999 || b > 999) return null;
      if (a < 10 && b < 10 && S >= 10) {
        /* allow */
      }
      // prefer 2–3 digit when possible
      if (S >= 100 && a < 10 && Math.random() < 0.7) {
        a = randomInt(10, S - 10);
        b = S - a;
      }
      ans = S * c;
      return pack("D2", a + " × " + c + " + " + b + " × " + c + " = ?", ans, {
        op: "+",
        S: S,
        nums: [a, b, c],
      });
    });
  }

  // —— D3 (a±b)÷c ——
  function genD3() {
    return tryN(200, function () {
      var c = randomInt(2, 25);
      var q1 = randomInt(1, 10);
      var q2 = randomInt(1, 10);
      var a = q1 * c;
      var b = q2 * c;
      var useMinus = Math.random() < 0.5;
      var inner;
      var ans;
      if (useMinus) {
        if (a < b) {
          var t = a;
          a = b;
          b = t;
          t = q1;
          q1 = q2;
          q2 = t;
        }
        if (a === b) return null;
        inner = a - b;
        if (inner < 10) return null;
        if (!hasBorrowSub(a, b)) return null;
        ans = q1 - q2;
      } else {
        inner = a + b;
        if (inner < 10) return null;
        if (!hasCarryAdd(a, b)) return null;
        ans = q1 + q2;
      }
      if (ans < 0) return null;
      if (useMinus) {
        return pack("D3", "(" + a + " − " + b + ") ÷ " + c + " = ?", ans, {
          op: "−",
          nums: [a, b, c],
        });
      }
      return pack("D3", "(" + a + " + " + b + ") ÷ " + c + " = ?", ans, {
        op: "+",
        nums: [a, b, c],
      });
    });
  }

  // —— D4 k÷(a±b) 假分配坑 ——
  function genD4() {
    return tryN(200, function () {
      var useMinus = Math.random() < 0.4;
      var a;
      var b;
      var s;
      var i;
      var j;
      var candidates = [];
      for (i = 2; i <= 9; i += 1) {
        for (j = 2; j <= 9; j += 1) {
          if (useMinus) {
            if (i <= j) continue;
            s = i - j;
          } else {
            s = i + j;
          }
          if (s < 2 || s > 9) continue;
          candidates.push([i, j, s]);
        }
      }
      if (!candidates.length) return null;
      var trip = pick(candidates);
      a = trip[0];
      b = trip[1];
      s = trip[2];
      function lcm2(x, y) {
        function gcd(u, v) {
          var r;
          while (v) {
            r = u % v;
            u = v;
            v = r;
          }
          return u;
        }
        return (x / gcd(x, y)) * y;
      }
      var L = lcm2(lcm2(a, b), s);
      var maxMult = Math.floor(98 / Math.max(a, b, s));
      // k = m*L; k/a < 99 → m*L/a < 99
      var maxM = 98;
      maxM = Math.min(maxM, Math.floor((98 * a) / L - 0.0001) || 0);
      maxM = Math.min(maxM, Math.floor((98 * b) / L));
      maxM = Math.min(maxM, Math.floor((98 * s) / L));
      if (maxM < 1) return null;
      var m = randomInt(1, maxM);
      var k = m * L;
      if (k % a !== 0 || k % b !== 0 || k % s !== 0) return null;
      if (k / a >= 99 || k / b >= 99 || k / s >= 99) return null;
      if (k / a < 1) return null;
      var ans = k / s;
      if (useMinus) {
        return pack("D4", k + " ÷ (" + a + " − " + b + ") = ?", ans, {
          op: "−",
          nums: [k, a, b],
        });
      }
      return pack("D4", k + " ÷ (" + a + " + " + b + ") = ?", ans, {
        op: "+",
        nums: [k, a, b],
      });
    });
  }

  var TYPE_GENS = {
    A1: genA1,
    A2: genA2,
    A3: genA3,
    A4: genA4,
    A5: genA5,
    A6: genA6,
    A7: genA7,
    A8: genA8,
    M1: genM1,
    M2: genM2,
    M3: genM3,
    M4: genM4,
    M5: genM5,
    M6: genM6,
    M7: genM7,
    M8: genM8,
    D1: genD1,
    D2: genD2,
    D3: genD3,
    D4: genD4,
  };

  /** 检验用固定顺序：A1–A8 → M1–M8 → D1–D4，不打乱 */
  var ORDERED_TYPE_IDS = [
    "A1",
    "A2",
    "A3",
    "A4",
    "A5",
    "A6",
    "A7",
    "A8",
    "M1",
    "M2",
    "M3",
    "M4",
    "M5",
    "M6",
    "M7",
    "M8",
    "D1",
    "D2",
    "D3",
    "D4",
  ];

  var RUN_SIZE = ORDERED_TYPE_IDS.length;
  var runCursor = 0;
  /** 本局型序：默认检验固定序；训练 resetRun({ shuffle:true }) 后为打乱副本 */
  var runTypeOrder = ORDERED_TYPE_IDS.slice();

  var FALLBACKS_BY_TYPE = {
    A1: pack("A1", "128 − 45 − 55 = ?", 28, { slot: "b+c", S: 100, nums: [128, 45, 55] }),
    A4: pack("A4", "37 + 63 + 12 = ?", 112, { slot: "a+b", S: 100, nums: [37, 63, 12] }),
    M4: pack("M4", "8 × 25 × 3 = ?", 600, { slot: "a*b", P: 100, nums: [8, 25, 3] }),
    D1: pack("D1", "(100 − 3) × 8 = ?", 776, { op: "−", nums: [100, 3, 8] }),
    D2: pack("D2", "37 × 5 + 63 × 5 = ?", 500, { op: "+", S: 100, nums: [37, 63, 5] }),
  };

  function generateByType(typeId) {
    var fn = TYPE_GENS[typeId];
    if (!fn) return null;
    var q = fn();
    if (q) return q;
    var i;
    for (i = 0; i < 40; i += 1) {
      q = fn();
      if (q) return q;
    }
    if (FALLBACKS_BY_TYPE[typeId]) return FALLBACKS_BY_TYPE[typeId];
    return FALLBACKS_BY_TYPE.A1;
  }

  /**
   * @param {{ shuffle?: boolean }} [opts]
   * shuffle:true → 训练局打乱 20 型顺序；默认/false → 检验卷固定 A1…D4。
   */
  function resetRun(opts) {
    runCursor = 0;
    runTypeOrder = ORDERED_TYPE_IDS.slice();
    if (opts && opts.shuffle) shuffleInPlace(runTypeOrder);
  }

  /**
   * 按下局型序出下一题；opts.typeId 可指定单型。
   * 超过 20 题后从头循环（管理端一页固定 20，一般不触发）。
   */
  function generateQuestion(opts) {
    var typeId;
    if (opts && opts.typeId) {
      typeId = opts.typeId;
    } else {
      typeId = runTypeOrder[runCursor % RUN_SIZE];
      runCursor += 1;
    }
    return generateByType(typeId);
  }

  /** 一整轮检验题：20 型各 1，固定顺序 */
  function buildInspectionRun() {
    resetRun({ shuffle: false });
    var run = [];
    var i;
    for (i = 0; i < RUN_SIZE; i += 1) {
      run.push(generateQuestion());
    }
    return run;
  }

  global.JmlCleverBrackets = {
    TYPE_IDS: ORDERED_TYPE_IDS.slice(),
    ORDERED_TYPE_IDS: ORDERED_TYPE_IDS.slice(),
    RUN_SIZE: RUN_SIZE,
    generateByType: generateByType,
    generateQuestion: generateQuestion,
    resetRun: resetRun,
    buildInspectionRun: buildInspectionRun,
  };
})(typeof window !== "undefined" ? window : this);
