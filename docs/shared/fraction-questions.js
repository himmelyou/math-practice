/**
 * 分数运算打印出题 F1–F4 + X 混合卷（仅管理端习题纸）
 * F1–F4 每页 24 题：上段 12 + 下段 12；段内左右各 6。
 * F2 比大小：3 同分母、3 同分子、4 通分型、2 基准(对1/2或对1)；题面最简真分数；无等号。
 * F4 乘：3 整×分、3 分×整、4 分×分(对角可约)、2 含带分数。
 * F4 除：3 分÷整、3 整÷真分、4 分÷分(可约)、2 ÷带分数。
 * X：线下混合卷两页，约分/比大小/加减/乘法/除法各 8（加减为同分母 4 + 异分母 4）。
 */
(function (global) {
  var QUESTIONS_PER_PAGE = 24;
  var SECTION_SIZE = 12;
  var X_LEVEL_INDEX = 4;
  var X_SECTION_SIZE = 8;

  var LEVEL_DEFS = [
    { id: "F1", name: "第 1 级 · 形态", sections: ["约分", "假分数与带分数"] },
    { id: "F2", name: "第 2 级 · 通分与比较", sections: ["通分", "比大小"] },
    { id: "F3", name: "第 3 级 · 加减", sections: ["同分母加减", "异分母加减"] },
    { id: "F4", name: "第 4 级 · 乘除", sections: ["乘法", "除法"] },
    {
      id: "X",
      name: "混合练习（线下）",
      sections: ["约分", "比大小", "加减", "乘法", "除法"],
      worksheetKind: "mixedPacket",
    },
  ];

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffleArray(arr) {
    var a = arr.slice();
    var i;
    var j;
    var t;
    for (i = a.length - 1; i > 0; i -= 1) {
      j = randomInt(0, i);
      t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      var r = a % b;
      a = b;
      b = r;
    }
    return a || 1;
  }

  function lcm(a, b) {
    return Math.abs(a / gcd(a, b) * b);
  }

  function simplify(n, d) {
    if (d < 0) {
      n = -n;
      d = -d;
    }
    if (d === 0) return { n: n, d: 1 };
    var g = gcd(n, d);
    return { n: n / g, d: d / g };
  }

  function fracHtml(n, d) {
    return (
      '<span class="jml-ws-frac">' +
      '<span class="jml-ws-frac-num">' +
      n +
      "</span>" +
      '<span class="jml-ws-frac-den">' +
      d +
      "</span></span>"
    );
  }

  /** 最简；假分数化带分数；整数不带分数线 */
  function valueHtml(n, d) {
    var s = simplify(n, d);
    n = s.n;
    d = s.d;
    if (d === 1) return String(n);
    if (n === 0) return "0";
    var neg = n < 0;
    n = Math.abs(n);
    var whole = Math.floor(n / d);
    var rem = n % d;
    var html = "";
    if (neg) html += "−";
    if (whole && rem) html += whole + "&nbsp;" + fracHtml(rem, d);
    else if (whole) html += String(whole);
    else html += fracHtml(rem, d);
    return html;
  }

  function valueText(n, d) {
    var s = simplify(n, d);
    n = s.n;
    d = s.d;
    if (d === 1) return String(n);
    if (n === 0) return "0";
    var neg = n < 0;
    n = Math.abs(n);
    var whole = Math.floor(n / d);
    var rem = n % d;
    var t = neg ? "-" : "";
    if (whole && rem) return t + whole + " " + rem + "/" + d;
    if (whole) return t + String(whole);
    return t + rem + "/" + d;
  }

  function isLowest(n, d) {
    return d > 1 && gcd(n, d) === 1;
  }

  function pickCoprimeProper(d) {
    var n;
    var t;
    for (t = 0; t < 30; t += 1) {
      n = pickProper(d);
      if (isLowest(n, d)) return n;
    }
    return 1;
  }

  function pickCoprimeImproper(d) {
    var n;
    var t;
    for (t = 0; t < 40; t += 1) {
      n = d + randomInt(1, Math.max(2, d * 3));
      if (n % d === 0) n += 1;
      if (isLowest(n, d)) return n;
    }
    return d + 1;
  }

  /** 题面带分数：分数部分保持原分母，不预约分 */
  function promptMixedHtml(whole, n, d) {
    return whole + "&nbsp;" + fracHtml(n, d);
  }

  function pickDen() {
    return randomInt(2, 12);
  }

  function pickProper(d) {
    return randomInt(1, d - 1);
  }

  /** {kind:'p'|'i'|'m', n, d} 统一成假分数分子 */
  function toImproper(v) {
    if (v.kind === "m") return v.whole * v.d + v.n;
    return v.n;
  }

  function renderOperand(v) {
    if (v.kind === "m") return promptMixedHtml(v.whole, v.n, v.d);
    return fracHtml(v.n, v.d);
  }

  function pickProperVal() {
    var d = pickDen();
    return { kind: "p", n: pickCoprimeProper(d), d: d };
  }

  function pickImproperVal() {
    var d = pickDen();
    return { kind: "i", n: pickCoprimeImproper(d), d: d };
  }

  function pickMixedVal() {
    var d = pickDen();
    return { kind: "m", whole: randomInt(1, 5), n: pickCoprimeProper(d), d: d };
  }

  function pickOperandMix() {
    var r = Math.random();
    if (r < 0.34) return pickProperVal();
    if (r < 0.67) return pickImproperVal();
    return pickMixedVal();
  }

  function operandIsLowest(v) {
    return isLowest(v.n, v.d);
  }

  function q(promptHtml, answerHtml, answerText, section, extra) {
    var o = {
      promptHtml: promptHtml,
      answerHtml: answerHtml,
      answer: answerText,
      prompt: answerText,
      section: section,
    };
    var k;
    if (extra) {
      for (k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k];
      }
    }
    return o;
  }

  function uniquePush(list, item, key, seen) {
    if (seen[key]) return false;
    seen[key] = 1;
    list.push(item);
    return true;
  }

  function fillSection(n, factory) {
    var list = [];
    var seen = Object.create(null);
    var guard = 0;
    while (list.length < n && guard < n * 80) {
      guard += 1;
      factory(list, seen);
    }
    return shuffleArray(list).slice(0, n);
  }

  function buildSimplify() {
    return fillSection(SECTION_SIZE, function (list, seen) {
      var d0 = randomInt(2, 9);
      var n0 = pickProper(d0);
      var k = randomInt(2, 6);
      var n = n0 * k;
      var d = d0 * k;
      if (d > 36) return;
      if (gcd(n, d) === 1) return;
      var s = simplify(n, d);
      uniquePush(
        list,
        q(fracHtml(n, d) + " =", valueHtml(s.n, s.d), valueText(s.n, s.d), "约分"),
        n + "/" + d,
        seen
      );
    });
  }

  function buildConvert() {
    return fillSection(SECTION_SIZE, function (list, seen) {
      if (Math.random() < 0.5) {
        var d = pickDen();
        var n = pickCoprimeImproper(d);
        uniquePush(
          list,
          q(fracHtml(n, d) + " =", valueHtml(n, d), valueText(n, d), "假分数与带分数"),
          "i-" + n + "/" + d,
          seen
        );
      } else {
        var d2 = pickDen();
        var w = randomInt(1, 6);
        var n2 = pickCoprimeProper(d2);
        var imp = w * d2 + n2;
        uniquePush(
          list,
          q(promptMixedHtml(w, n2, d2) + " =", fracHtml(imp, d2), imp + "/" + d2, "假分数与带分数"),
          "m-" + w + "-" + n2 + "/" + d2,
          seen
        );
      }
    });
  }

  function buildCommonDen() {
    return fillSection(SECTION_SIZE, function (list, seen) {
      var d1 = pickDen();
      var d2 = pickDen();
      if (d1 === d2) d2 = d1 === 12 ? 8 : d1 + 1;
      var n1 = pickCoprimeProper(d1);
      var n2 = pickCoprimeProper(d2);
      if (d1 === d2) return;
      var L = lcm(d1, d2);
      if (L > 60) return;
      var a1 = n1 * (L / d1);
      var a2 = n2 * (L / d2);
      var html =
        fracHtml(n1, d1) +
        " 与 " +
        fracHtml(n2, d2) +
        " 通分：";
      var ansHtml = fracHtml(a1, L) + "，" + fracHtml(a2, L);
      var ansText = a1 + "/" + L + ", " + a2 + "/" + L;
      uniquePush(list, q(html, ansHtml, ansText, "通分"), n1 + "/" + d1 + "|" + n2 + "/" + d2, seen);
    });
  }

  /**
   * F2 比大小 12 题：3 同分母、3 同分子、4 通分型、2 基准；
   * 题面真分数最简；答案仅 > / <（无 =）。X 卷 takeN 8 同池截取。
   */
  function buildCompare() {
    var kinds = shuffleArray([0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
    var ki = 0;
    return fillSection(SECTION_SIZE, function (list, seen) {
      if (ki >= kinds.length) return;
      var kind = kinds[ki];
      var A;
      var B;
      var d;
      var n;
      var dens;
      var d1;
      var d2;
      var n1;
      var n2;
      var left;
      var right;
      var mark;
      var html;
      var guard;
      var aHalf;
      var bHalf;

      if (kind === 0) {
        d = randomInt(3, 12);
        n1 = pickCoprimeProper(d);
        n2 = pickCoprimeProper(d);
        if (n1 === n2) return;
        A = { n: n1, d: d };
        B = { n: n2, d: d };
      } else if (kind === 1) {
        n = randomInt(1, 5);
        d1 = randomInt(n + 1, 12);
        d2 = randomInt(n + 1, 12);
        if (d1 === d2 || !isLowest(n, d1) || !isLowest(n, d2)) return;
        A = { n: n, d: d1 };
        B = { n: n, d: d2 };
      } else if (kind === 2) {
        dens = Math.random() < 0.65 ? densRelated() : densGeneral();
        if (dens[0] === dens[1]) return;
        A = { n: pickCoprimeProper(dens[0]), d: dens[0] };
        B = { n: pickCoprimeProper(dens[1]), d: dens[1] };
        if (A.n === B.n) return;
        if (A.n === A.d - 1 && B.n === B.d - 1) return;
        left = A.n * B.d;
        right = B.n * A.d;
        if (left === right) return;
        aHalf = A.n * 2 - A.d;
        bHalf = B.n * 2 - B.d;
        if (aHalf * bHalf < 0) return;
        if (aHalf === 0 || bHalf === 0) return;
      } else if (Math.random() < 0.55) {
        /* 分居 1/2 两侧 */
        guard = 0;
        A = null;
        do {
          guard += 1;
          dens = densGeneral();
          d1 = dens[0];
          d2 = dens[1];
          if (d1 < 4 || d2 < 4) continue;
          n1 = randomInt(1, Math.floor((d1 - 1) / 2));
          n2 = randomInt(Math.floor(d2 / 2) + 1, d2 - 1);
          if (!isLowest(n1, d1) || !isLowest(n2, d2)) continue;
          if (n1 * 2 >= d1 || n2 * 2 <= d2) continue;
          A = { n: n1, d: d1 };
          B = { n: n2, d: d2 };
          if (Math.random() < 0.5) {
            var swap = A;
            A = B;
            B = swap;
          }
          break;
        } while (guard < 50);
        if (!A) return;
      } else {
        /* 都接近 1：比「离 1 多远」 */
        d1 = randomInt(3, 12);
        d2 = randomInt(3, 12);
        if (d1 === d2) return;
        A = { n: d1 - 1, d: d1 };
        B = { n: d2 - 1, d: d2 };
      }

      if (!isLowest(A.n, A.d) || !isLowest(B.n, B.d)) return;
      if (A.n === B.n && A.d === B.d) return;
      left = A.n * B.d;
      right = B.n * A.d;
      if (left === right) return;
      mark = left > right ? ">" : "<";
      html =
        fracHtml(A.n, A.d) +
        ' <span class="jml-ws-frac-blank">____</span> ' +
        fracHtml(B.n, B.d);
      if (
        uniquePush(
          list,
          q(html, mark, mark, "比大小"),
          A.n + "/" + A.d + mark + B.n + "/" + B.d,
          seen
        )
      ) {
        ki += 1;
      }
    });
  }

  function buildSameDenOp() {
    return fillSection(SECTION_SIZE, function (list, seen) {
      var op = Math.random() < 0.5 ? "+" : "−";
      var A = pickOperandMix();
      var B;
      var tries = 0;
      do {
        B = pickOperandMix();
        B.d = A.d;
        if (B.kind === "p") B.n = pickCoprimeProper(A.d);
        else if (B.kind === "i") B.n = pickCoprimeImproper(A.d);
        else B.n = pickCoprimeProper(A.d);
        tries += 1;
      } while (
        tries < 20 &&
        ((op === "−" && toImproper(A) === toImproper(B)) || !operandIsLowest(B))
      );
      if (!operandIsLowest(A) || !operandIsLowest(B) || A.d !== B.d) return;
      var an = toImproper(A);
      var bn = toImproper(B);
      var d = A.d;
      if (op === "−" && an < bn) {
        var tmp = A;
        A = B;
        B = tmp;
        an = toImproper(A);
        bn = toImproper(B);
      }
      var resN = op === "+" ? an + bn : an - bn;
      uniquePush(
        list,
        q(
          renderOperand(A) + " " + op + " " + renderOperand(B) + " =",
          valueHtml(resN, d),
          valueText(resN, d),
          "同分母加减"
        ),
        renderOperand(A) + op + renderOperand(B),
        seen
      );
    });
  }

  function densRelated() {
    var small = randomInt(2, 6);
    var k = randomInt(2, 4);
    var big = small * k;
    if (big > 12) {
      small = 2;
      big = randomInt(2, 6) * 2;
      if (big > 12) big = 12;
    }
    return Math.random() < 0.5 ? [small, big] : [big, small];
  }

  function densGeneral() {
    var pairs = [
      [2, 3],
      [2, 5],
      [3, 4],
      [3, 5],
      [4, 5],
      [3, 7],
      [4, 7],
      [5, 6],
      [2, 7],
      [3, 8],
    ];
    return pairs[randomInt(0, pairs.length - 1)].slice();
  }

  function buildUnlikeOp() {
    var relatedQuota = 8;
    var iRel = 0;
    return fillSection(SECTION_SIZE, function (list, seen) {
      var wantRel = iRel < relatedQuota;
      var dens = wantRel ? densRelated() : densGeneral();
      var op = Math.random() < 0.5 ? "+" : "−";
      var A = pickOperandMix();
      var B = pickOperandMix();
      A.d = dens[0];
      B.d = dens[1];
      if (A.kind === "p") A.n = pickCoprimeProper(A.d);
      else if (A.kind === "i") A.n = pickCoprimeImproper(A.d);
      else A.n = pickCoprimeProper(A.d);
      if (B.kind === "p") B.n = pickCoprimeProper(B.d);
      else if (B.kind === "i") {
        B.n = pickCoprimeImproper(B.d);
      } else B.n = pickCoprimeProper(B.d);
      if (!operandIsLowest(A) || !operandIsLowest(B) || A.d === B.d) return;
      var L = lcm(A.d, B.d);
      var an = toImproper(A) * (L / A.d);
      var bn = toImproper(B) * (L / B.d);
      if (op === "−" && an < bn) {
        var tmp = A;
        A = B;
        B = tmp;
        var t2 = an;
        an = bn;
        bn = t2;
      }
      var resN = op === "+" ? an + bn : an - bn;
      var item = q(
        renderOperand(A) + " " + op + " " + renderOperand(B) + " =",
        valueHtml(resN, L),
        valueText(resN, L),
        "异分母加减"
      );
      if (uniquePush(list, item, item.promptHtml, seen) && wantRel) iRel += 1;
    });
  }

  /** 真分数，题面已最简；可选「与某数互素」 */
  function pickProperValCapped(dMax) {
    var d = randomInt(2, dMax || 12);
    return { kind: "p", n: pickCoprimeProper(d), d: d };
  }

  /**
   * 造一对可对角约分的真分数 (n1/d1)×(n2/d2)：
   * gcd(n1,d2)>1 或 gcd(n2,d1)>1；题面两侧已最简；分母≤12。
   */
  function makeCancelProperPair() {
    var t;
    for (t = 0; t < 80; t += 1) {
      var g1 = randomInt(2, 5);
      var g2 = Math.random() < 0.55 ? randomInt(2, 4) : 1;
      var n1p = randomInt(1, 5);
      var d2p = randomInt(2, 6);
      if (gcd(n1p, d2p) !== 1) continue;
      var n1 = n1p * g1;
      var d2 = d2p * g1;
      if (d2 > 12 || n1 >= d2) continue;
      var n2p = randomInt(1, 5);
      var d1p = randomInt(2, 6);
      if (g2 > 1 && gcd(n2p, d1p) !== 1) continue;
      var n2 = n2p * g2;
      var d1 = d1p * g2;
      if (d1 > 12 || n2 >= d1) continue;
      if (gcd(n1, d1) !== 1 || gcd(n2, d2) !== 1) continue;
      if (gcd(n1, d2) === 1 && gcd(n2, d1) === 1) continue;
      if (n1 * n2 > 120 || d1 * d2 > 96) continue;
      return {
        A: { kind: "p", n: n1, d: d1 },
        B: { kind: "p", n: n2, d: d2 },
      };
    }
    return {
      A: { kind: "p", n: 2, d: 3 },
      B: { kind: "p", n: 3, d: 4 },
    };
  }

  /**
   * 除法 A÷B 化乘倒数后可约：A、B 真分数最简；
   * gcd(A.n,B.n)>1 或 gcd(B.d,A.d)>1。
   */
  function makeCancelDivProperPair() {
    var t;
    for (t = 0; t < 80; t += 1) {
      var g = randomInt(2, 5);
      var anp = randomInt(1, 4);
      var bnp = randomInt(1, 4);
      if (gcd(anp, bnp) !== 1) continue;
      var an = anp * g;
      var bn = bnp * g;
      if (an + 1 > 12 || bn + 1 > 12) continue;
      var ad = randomInt(an + 1, 12);
      if (gcd(an, ad) !== 1) continue;
      var bd = randomInt(bn + 1, 12);
      if (gcd(bn, bd) !== 1) continue;
      if (an * bd > 120 || ad * bn > 96) continue;
      return {
        A: { kind: "p", n: an, d: ad },
        B: { kind: "p", n: bn, d: bd },
      };
    }
    return {
      A: { kind: "p", n: 4, d: 5 },
      B: { kind: "p", n: 2, d: 3 },
    };
  }

  function mulHasCrossCancel(A, B) {
    return gcd(toImproper(A), B.d) > 1 || gcd(toImproper(B), A.d) > 1;
  }

  function divHasCrossCancel(A, B) {
    // A÷B → (a/ad)×(bd/bn)
    var an = toImproper(A);
    var ad = A.d;
    var bn = toImproper(B);
    var bd = B.d;
    return gcd(an, bn) > 1 || gcd(bd, ad) > 1;
  }

  /**
   * F4 乘法 12 题：3 整数×分、3 分×整数、4 分×分(可约)、2 含带分数。
   * X 卷 takeN 8 题时同池洗牌截取。
   */
  function buildMul() {
    var kinds = shuffleArray([0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
    var ki = 0;
    return fillSection(SECTION_SIZE, function (list, seen) {
      if (ki >= kinds.length) return;
      var kind = kinds[ki];
      var k;
      var A;
      var B;
      var pair;
      var resN;
      var resD;
      var html;
      var item;
      var guard;
      if (kind === 0) {
        k = randomInt(2, 9);
        A = Math.random() < 0.75 ? pickProperValCapped(12) : pickImproperVal();
        if (A.kind === "i" && toImproper(A) * k > 200) return;
        resN = toImproper(A) * k;
        resD = A.d;
        html = k + " × " + renderOperand(A) + " =";
      } else if (kind === 1) {
        k = randomInt(2, 9);
        A = Math.random() < 0.75 ? pickProperValCapped(12) : pickImproperVal();
        if (A.kind === "i" && toImproper(A) * k > 200) return;
        resN = toImproper(A) * k;
        resD = A.d;
        html = renderOperand(A) + " × " + k + " =";
      } else if (kind === 2) {
        pair = makeCancelProperPair();
        A = pair.A;
        B = pair.B;
        if (!mulHasCrossCancel(A, B)) return;
        resN = toImproper(A) * toImproper(B);
        resD = A.d * B.d;
        html = renderOperand(A) + " × " + renderOperand(B) + " =";
      } else {
        guard = 0;
        do {
          guard += 1;
          if (Math.random() < 0.55) {
            A = pickMixedVal();
            k = randomInt(2, 6);
            if (toImproper(A) * k > 180) continue;
            resN = toImproper(A) * k;
            resD = A.d;
            html = renderOperand(A) + " × " + k + " =";
            break;
          }
          A = pickMixedVal();
          B = pickProperValCapped(10);
          if (toImproper(A) * toImproper(B) > 200 || A.d * B.d > 96) continue;
          resN = toImproper(A) * toImproper(B);
          resD = A.d * B.d;
          html = renderOperand(A) + " × " + renderOperand(B) + " =";
          break;
        } while (guard < 40);
        if (guard >= 40) return;
      }
      item = q(html, valueHtml(resN, resD), valueText(resN, resD), "乘法");
      if (uniquePush(list, item, html, seen)) ki += 1;
    });
  }

  /**
   * F4 除法 12 题：3 分÷整、3 整÷真分、4 分÷分(可约)、2 ÷带分数。
   */
  function buildDiv() {
    var kinds = shuffleArray([0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
    var ki = 0;
    return fillSection(SECTION_SIZE, function (list, seen) {
      if (ki >= kinds.length) return;
      var kind = kinds[ki];
      var A;
      var B;
      var k;
      var pair;
      var resN;
      var resD;
      var html;
      var item;
      var guard;
      if (kind === 0) {
        A = Math.random() < 0.7 ? pickProperValCapped(12) : pickImproperVal();
        k = randomInt(2, 9);
        resN = toImproper(A);
        resD = A.d * k;
        html = renderOperand(A) + " ÷ " + k + " =";
      } else if (kind === 1) {
        k = randomInt(2, 9);
        B = pickProperValCapped(12);
        resN = k * B.d;
        resD = B.n;
        html = k + " ÷ " + renderOperand(B) + " =";
      } else if (kind === 2) {
        pair = makeCancelDivProperPair();
        A = pair.A;
        B = pair.B;
        if (!divHasCrossCancel(A, B)) return;
        resN = toImproper(A) * B.d;
        resD = A.d * B.n;
        if (resN > 200 || resD > 96) return;
        html = renderOperand(A) + " ÷ " + renderOperand(B) + " =";
      } else {
        guard = 0;
        do {
          guard += 1;
          B = pickMixedVal();
          if (toImproper(B) > 30) continue;
          if (Math.random() < 0.5) {
            k = randomInt(2, 9);
            resN = k * B.d;
            resD = toImproper(B);
            if (resN > 200) continue;
            html = k + " ÷ " + renderOperand(B) + " =";
            break;
          }
          A = pickProperValCapped(10);
          resN = toImproper(A) * B.d;
          resD = A.d * toImproper(B);
          if (resN > 200 || resD > 120) continue;
          html = renderOperand(A) + " ÷ " + renderOperand(B) + " =";
          break;
        } while (guard < 40);
        if (guard >= 40) return;
      }
      item = q(html, valueHtml(resN, resD), valueText(resN, resD), "除法");
      if (uniquePush(list, item, html, seen)) ki += 1;
    });
  }

  var SECTION_BUILDERS = [
    [buildSimplify, buildConvert],
    [buildCommonDen, buildCompare],
    [buildSameDenOp, buildUnlikeOp],
    [buildMul, buildDiv],
  ];

  function clampLevelIndex(i) {
    return Math.max(0, Math.min(LEVEL_DEFS.length - 1, Math.floor(Number(i) || 0)));
  }

  function takeN(builder, n) {
    var list = [];
    var guard = 0;
    while (list.length < n && guard < 30) {
      guard += 1;
      list = list.concat(builder());
    }
    return list.slice(0, n);
  }

  /** X 混合卷：两页；第 1 页约分+比大小+加减，第 2 页乘法+除法。 */
  function buildXPacket() {
    var add = shuffleArray(
      takeN(buildSameDenOp, 4).concat(takeN(buildUnlikeOp, 4))
    );
    return [
      {
        pageTitleSuffix: "",
        sections: [
          { title: "约分", questions: takeN(buildSimplify, X_SECTION_SIZE) },
          { title: "比大小", questions: takeN(buildCompare, X_SECTION_SIZE) },
          { title: "加减", questions: add },
        ],
      },
      {
        pageTitleSuffix: "（续）",
        sections: [
          { title: "乘法", questions: takeN(buildMul, X_SECTION_SIZE) },
          { title: "除法", questions: takeN(buildDiv, X_SECTION_SIZE) },
        ],
      },
    ];
  }

  function buildRun(levelIndex, count) {
    levelIndex = clampLevelIndex(levelIndex);
    if (levelIndex === X_LEVEL_INDEX) {
      var packet = buildXPacket();
      var flat = [];
      var p;
      var s;
      for (p = 0; p < packet.length; p += 1) {
        for (s = 0; s < packet[p].sections.length; s += 1) {
          flat = flat.concat(packet[p].sections[s].questions);
        }
      }
      if (count == null || count === "") return flat;
      count = Math.max(0, Math.floor(Number(count) || 0));
      return flat.slice(0, count);
    }
    if (count == null || count === "") count = QUESTIONS_PER_PAGE;
    count = Math.max(0, Math.floor(Number(count) || 0));
    var builders = SECTION_BUILDERS[levelIndex];
    var topN = Math.min(SECTION_SIZE, Math.ceil(count / 2));
    var botN = Math.max(0, count - topN);
    var top = builders[0]().slice(0, topN);
    var bot = builders[1]().slice(0, botN);
    while (top.length < topN) top = top.concat(builders[0]()).slice(0, topN);
    while (bot.length < botN) bot = bot.concat(builders[1]()).slice(0, botN);
    return top.concat(bot);
  }

  function buildQuestion(levelIndex) {
    var run = buildRun(levelIndex, 2);
    return run[0] || buildRun(levelIndex, 24)[0];
  }

  var LEVEL_LABELS = LEVEL_DEFS.map(function (level) {
    return (level.id || "") + " · " + String(level.name || "").replace(/^第\s*\d+\s*级\s*·\s*/, "");
  });

  global.JmlFraction = {
    LEVEL_COUNT: LEVEL_DEFS.length,
    X_LEVEL_INDEX: X_LEVEL_INDEX,
    QUESTIONS_PER_PAGE: QUESTIONS_PER_PAGE,
    SECTION_SIZE: SECTION_SIZE,
    X_SECTION_SIZE: X_SECTION_SIZE,
    LEVEL_LABELS: LEVEL_LABELS,
    LEVEL_DEFS: LEVEL_DEFS,
    buildQuestion: buildQuestion,
    buildRun: buildRun,
    buildXPacket: buildXPacket,
    getLevelMeta: function (levelIndex) {
      return LEVEL_DEFS[clampLevelIndex(levelIndex)];
    },
  };
})(typeof window !== "undefined" ? window : this);
