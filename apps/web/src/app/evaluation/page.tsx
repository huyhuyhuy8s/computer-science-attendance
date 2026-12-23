import type { Metadata } from "next";
import Link from "next/link";
import results from "@app/evaluation/results.json";
import { Brand } from "@components/brand";
import { LinePlot, number, oneIn, percent, type Series, ticks } from "@components/plot";
import { Section } from "@components/section";
import { Stage } from "@components/stage";
import { ThresholdExplorer } from "@components/threshold-explorer";
import { thresholds } from "@lib/thresholds";
import { liveScores } from "@server/check-in";

export const metadata: Metadata = {
  title: "Đánh giá kỹ thuật",
  description: "Độ chính xác, độ bền và giới hạn của hệ thống điểm danh bằng khuôn mặt, đo bằng thực nghiệm",
};
export const dynamic = "force-dynamic";

const { vietnamese, classroom, pose, planar, degrade, spoof, benchmarks, latency } = results;

const COLOR = {
  r50: "var(--primary)",
  r100: "var(--review)",
  mbf: "var(--warning)",
  lbp: "var(--muted-foreground)",
};
const MODELS = [
  { key: "r50", name: "ArcFace ResNet-50 (đang dùng)", data: "WebFace600K" },
  { key: "r100", name: "ArcFace ResNet-100", data: "Glint360K" },
  { key: "mbf", name: "ArcFace MobileFaceNet", data: "WebFace600K" },
  { key: "lbp", name: "LBP, không học sâu", data: "Không cần" },
] as const;
const DEGRADED = [
  { key: "dark", name: "Thiếu sáng", unit: (v: number) => `còn ${percent(v, 0)} độ sáng` },
  { key: "blur", name: "Mất nét", unit: (v: number) => `σ = ${v} px` },
  { key: "motion", name: "Rung tay", unit: (v: number) => `vệt ${v} px` },
  { key: "small", name: "Mặt nhỏ", unit: (v: number) => `rộng ${v} px` },
  { key: "noise", name: "Nhiễu hạt", unit: (v: number) => `σ = ${v}` },
  { key: "cover", name: "Che từ cằm lên", unit: (v: number) => `che ${percent(v, 0)} ảnh` },
] as const;

const at = (grid: number[], values: number[], t: number) => values[grid.findIndex((g) => Math.abs(g - t) < 0.001)];
const shares = ticks(0, 1, 0.25, (n) => percent(n, 0));
const tiny = [
  { at: 1e-6, label: "10⁻⁶" },
  { at: 1e-4, label: "10⁻⁴" },
  { at: 1e-2, label: "10⁻²" },
  { at: 1, label: "1" },
];

export default async function EvaluationPage() {
  const { high, low, margin } = thresholds();
  const fused = classroom.template.mean_of_5;
  const grid = classroom.threshold;
  const review = at(grid, fused.refuse, high);
  const refused = at(grid, fused.refuse, low);
  const lookalike = at(grid, fused.friend, high);
  const oldReview = at(grid, classroom.template.best_of_5.refuse, results.thresholds.old.high);
  const lfw = benchmarks.lfw.all_pairs.rates;
  const lfwFmr = at(lfw.threshold, lfw.fmr, 0.35);
  const live = await liveScores();
  const search = classroom.identify.rows.filter((r) => r.high === high && r.margin === margin);
  const print = (estimator: string, cut: number) =>
    planar.rows.find((r) => r.estimator === estimator && r.cut === cut && r.distance === 1)!;
  const pad = spoof.models.MiniFASNetV2;
  const curve = (m: (typeof MODELS)[number]): Series => ({
    name: m.name,
    x: vietnamese.models[m.key].curve.fmr,
    y: vietnamese.models[m.key].curve.tar,
    color: COLOR[m.key],
    dash: m.key === "lbp",
  });
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Điểm danh HCMUTE, về trang chính">
            <Brand />
          </Link>
          <Link href="/" className="py-2 font-medium text-primary underline underline-offset-4">
            Vào hệ thống
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-14 px-4 py-6 sm:px-6 sm:py-10">
        <Stage>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Hệ thống nhận đúng người đến mức nào?
          </h1>
          <p className="mt-4 max-w-prose text-lg text-pretty">
            Trong 100 sinh viên đi học, {number(100 - review * 100, 0)} bạn được ghi nhận ngay,{" "}
            {number((review - refused) * 100, 0)} bạn chờ giảng viên xem lại và {number(refused * 100, 0)} bạn phải quét
            lại. Người giống nhất trong lớp điểm danh hộ mà lọt qua: {oneIn(lookalike)}.
          </p>
          <p className="mt-4 max-w-prose text-stage-muted text-pretty">
            Đo bằng đúng mã nguồn đang chạy, trên {number(vietnamese.images)} ảnh của {vietnamese.people} người Việt nổi
            tiếng, qua {number(classroom.classes)} lớp mô phỏng {classroom.size} người. Đã loại{" "}
            {vietnamese.suspect_labels} ảnh có vẻ gán nhầm tên. Chưa đo trên sinh viên thật.
          </p>
        </Stage>

        <Section title="Chọn ngưỡng: tiện cho sinh viên hay chặt với người điểm danh hộ">
          <p className="max-w-prose text-pretty">
            Mỗi khuôn mặt thành một dãy 512 số. Hai ảnh càng giống thì cosine giữa hai dãy càng gần 1. Ngưỡng cũ 0,55
            mới chỉ được thử trên khuôn mặt tổng hợp. Với ảnh người thật, nó khiến {percent(oldReview, 0)} sinh viên
            trung thực phải chờ duyệt. Chọn lại trên một nửa số người rồi kiểm tra trên nửa còn lại,{" "}
            {classroom.calibration.splits} lần, ngưỡng hợp lý nằm trong khoảng{" "}
            {number(classroom.calibration.high.low, 2)} đến {number(classroom.calibration.high.high, 2)}. Hệ thống dùng{" "}
            {number(high, 2)}, nghiêng về phía an toàn.
          </p>
          <ThresholdExplorer
            size={classroom.size}
            thresholds={grid}
            below={fused.refuse}
            lookalike={fused.friend}
            hist={classroom.hist}
            before={results.thresholds.old.high}
            now={high}
          />
        </Section>

        {search.length > 0 && (
          <Section title="Điểm danh không cần đăng nhập">
            <p className="max-w-prose text-pretty">
              Không có tài khoản thì câu hỏi khó hơn: không phải “có đúng người này không” mà là “đây là ai”. Càng tìm
              trong nhiều người, càng dễ có người lạ trông giống ai đó. Vì vậy chỉ tìm trong các lớp đang mở điểm danh,
              và người giống nhất phải hơn người giống nhì ít nhất {number(margin, 1)}.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-md text-left">
                <thead className="border-b text-sm text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Lớp mở cùng lúc</th>
                    <th className="py-2 pl-4 text-right font-medium">Nhận ra ngay</th>
                    <th className="py-2 pl-4 text-right font-medium">Nhầm sang bạn khác</th>
                    <th className="py-2 pl-4 text-right font-medium">Người lạ lọt qua</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {search.map((r) => (
                    <tr key={r.classes}>
                      <th scope="row" className="py-3 pr-4 font-medium">
                        {r.classes} lớp, {r.searched} người
                      </th>
                      <td className="py-3 pl-4 text-right tabular-nums">{percent(r.recognised)}</td>
                      <td className="py-3 pl-4 text-right tabular-nums">
                        {number(Math.round(r.wrong_person * r.students))} trên {number(r.students)}
                      </td>
                      <td className="py-3 pl-4 text-right tabular-nums">{oneIn(r.stranger_accepted)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}

        <Section title="Vì sao dùng ArcFace ResNet-50">
          <p className="max-w-prose text-pretty">
            Bốn cách mô tả khuôn mặt, so trên cùng {number(vietnamese.models.r50.impostor / 1e6, 0)} triệu cặp người
            khác nhau. ResNet-100 chính xác hơn một chút nhưng chậm hơn gần hai lần. MobileFaceNet nhanh nhất nhưng bỏ
            sót nhiều người Việt.
          </p>
          <LinePlot
            title="Tỉ lệ nhận ra đúng người, theo mức nhận nhầm chấp nhận được"
            series={MODELS.map(curve)}
            x={{ from: 1e-6, to: 1, log: true, ticks: tiny, label: "Tỉ lệ nhận nhầm (FMR), càng sang trái càng khó" }}
            y={{ from: 0, to: 1, ticks: shares, label: "Nhận ra đúng (TAR)" }}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-xl text-left">
              <thead className="border-b text-sm text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Mô hình</th>
                  <th className="py-2 pr-4 text-right font-medium">LFW</th>
                  <th className="py-2 pr-4 text-right font-medium">CALFW, khác tuổi</th>
                  <th className="py-2 pr-4 text-right font-medium">CPLFW, khác góc</th>
                  <th className="py-2 text-right font-medium">Người Việt, nhầm 1/100.000</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {MODELS.map((m) => (
                  <tr key={m.key}>
                    <th className="py-3 pr-4 font-medium" scope="row">
                      {m.name}
                    </th>
                    {([benchmarks.lfw, benchmarks.calfw, benchmarks.cplfw] as const).map((b, i) => (
                      <td key={i} className="py-3 pr-4 text-right tabular-nums">
                        {percent(b.models[m.key].accuracy, 2)}
                      </td>
                    ))}
                    <td className="py-3 text-right font-semibold tabular-nums">
                      {percent(vietnamese.models[m.key]["tar@1e-05"].tar)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="max-w-prose text-muted-foreground text-pretty">
            LFW gần như không phân biệt được ba mạng học sâu, còn trên người Việt chênh lệch rất rõ. Ở cùng ngưỡng 0,35,
            người Việt bị nhận nhầm nhiều gấp {number(vietnamese.models.r50.at["0.35"].fmr / lfwFmr, 0)} lần so với LFW.
            NIST cũng khuyến cáo phải đo trên chính nhóm người sẽ dùng.
          </p>
        </Section>

        <Section title="Quay đầu để chứng minh là người thật">
          <p className="max-w-prose text-pretty">
            Góc quay tính từ vị trí mũi so với hai mắt. Công thức cũ đo theo cạnh ảnh nên nghiêng đầu bị hiểu là quay
            đầu. Đo dọc theo đường nối hai mắt giảm sai số từ {number(pose.estimators.product.mae)}° còn{" "}
            {number(pose.estimators.levelled.mae)}°, tốt hơn cả mạng 3D chuyên dụng (
            {number(pose.estimators.dense_3d.mae)}°) mà không tốn thêm tính toán.
          </p>
          <div className="grid gap-8 md:grid-cols-2">
            {(
              [
                ["product", "Công thức cũ", "var(--warning)"],
                ["levelled", "Công thức đang dùng", "var(--primary)"],
              ] as const
            ).map(([key, name, color]) => (
              <LinePlot
                key={key}
                title={`${name}: sai số ${number(pose.estimators[key].mae)}°`}
                series={[{ name, x: pose.scatter.truth, y: pose.scatter[key], color, dots: true }]}
                x={{ from: -60, to: 60, ticks: ticks(-60, 60, 30, (n) => `${n}°`), label: "Góc quay thật" }}
                y={{ from: -1, to: 1, ticks: ticks(-1, 1, 0.5, (n) => number(n)), label: "Độ lệch mũi đo được" }}
              />
            ))}
          </div>
          <p className="max-w-prose text-pretty">
            Có thể nghiêng một tấm ảnh in để giả vờ quay đầu không? Có. Mô phỏng {print("product", 0.14).prints} ảnh in
            xoay trước camera ở khoảng cách gần:
          </p>
          <ul className="space-y-3">
            {[
              { name: "Cách cũ", row: print("product", 0.14), color: "bg-warning" },
              { name: "Chỉ đổi công thức", row: print("levelled", 0.14), color: "bg-warning" },
              { name: "Đang dùng: đổi công thức, đòi quay 23°", row: print("levelled", 0.25), color: "bg-primary" },
            ].map(({ name, row, color }) => (
              <li key={name}>
                <p className="flex justify-between gap-3">
                  {name} <span className="font-semibold tabular-nums">{percent(row.passes, 0)} lọt qua</span>
                </p>
                <div className="mt-1 h-3 rounded-full bg-muted">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${row.passes * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Phát hiện ảnh in và màn hình">
          <p className="max-w-prose text-pretty">
            Thử MiniFASNet, mạng chống giả mạo nhỏ gọn có mã nguồn mở, trên {number(spoof.live)} ảnh người thật và{" "}
            {number(spoof.spoof)} ảnh giả của CelebA-Spoof. Nếu chỉ chấp nhận làm phiền 1% người thật, vẫn còn{" "}
            {percent(pad["apcer@bpcer0.01"].apcer, 0)} ảnh giả lọt qua. Vì vậy hệ thống chưa dùng mạng này để chặn ai:
            một cảnh báo sai nhiều sẽ khiến giảng viên bỏ qua mọi cảnh báo.
          </p>
          <LinePlot
            title="Ảnh giả lọt qua, theo tỉ lệ người thật bị làm phiền"
            series={[
              {
                name: "MiniFASNetV2",
                x: pad.curve.bpcer,
                y: pad.curve.apcer,
                color: "var(--primary)",
              },
              {
                name: "Kết hợp với MiniFASNetV1SE",
                x: spoof.models.fused.curve.bpcer,
                y: spoof.models.fused.curve.apcer,
                color: "var(--warning)",
                dash: true,
              },
            ]}
            x={{
              from: 0,
              to: 0.5,
              ticks: ticks(0, 0.5, 0.1, (n) => percent(n, 0)),
              label: "Người thật bị chặn (BPCER)",
            }}
            y={{ from: 0, to: 1, ticks: shares, label: "Ảnh giả lọt qua (APCER)" }}
          />
        </Section>

        <Section title="Khi ảnh chụp không đẹp">
          <p className="max-w-prose text-pretty">
            {degrade.probes} ảnh được làm xấu dần. Mỗi hàng cho biết còn bao nhiêu người được ghi nhận ngay ở ngưỡng{" "}
            {number(high, 2)}. Ảnh gốc: {percent(degrade.clean["0.45"], 0)}.
          </p>
          <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {DEGRADED.map(({ key, name, unit }) => (
              <li key={key} className="space-y-2">
                <p className="font-medium">{name}</p>
                <ul className="space-y-1.5 text-sm">
                  {degrade.kinds[key].map((row) => (
                    <li key={row.level} className="grid grid-cols-[8.5rem_minmax(0,1fr)_2.75rem] items-center gap-2">
                      <span className="text-muted-foreground">{unit(row.level)}</span>
                      <span className="h-2.5 rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{ width: `${row.accept["0.45"] * 100}%` }}
                        />
                      </span>
                      <span className="text-right tabular-nums">{percent(row.accept["0.45"], 0)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Cả lớp điểm danh cùng lúc">
          <p className="max-w-prose text-pretty">
            Đo trên máy chủ thật, chỉ dùng CPU Intel i7-10750H. Thu nhỏ đầu vào của bộ tìm mặt từ 640 xuống 320 px giữ
            nguyên độ chính xác và phục vụ được nhiều người hơn hẳn. Mỗi lượt gửi là một ảnh chụp từ điện thoại, gồm tìm
            mặt, căn chỉnh và tính 512 số.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-md text-left">
              <thead className="border-b text-sm text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Cấu hình</th>
                  {latency.chosen.rows.map((r) => (
                    <th key={r.clients} className="py-2 pl-4 text-right font-medium">
                      {r.clients} người cùng lúc
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {[latency.before, latency.chosen].map((c) => (
                  <tr key={c.label}>
                    <th scope="row" className="py-3 pr-4 font-medium">
                      {c.label}
                    </th>
                    {c.rows.map((r) => (
                      <td key={r.clients} className="py-3 pl-4 text-right tabular-nums">
                        {number(r.p50_ms, 0)} ms
                        <span className="block text-sm text-muted-foreground">{number(r.per_second, 1)} ảnh/giây</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {live && (
          <Section title="Số liệu từ hệ thống đang chạy">
            <p className="max-w-prose text-pretty">
              {number(live.count)} lượt điểm danh đã ghi độ giống. Trung vị {number(live.median, 2)}, thấp nhất 5% là{" "}
              {number(live.p5, 2)}. Kiểm tra mất {number(live.ms / 1000, 1)} giây mỗi lượt. Số liệu gộp, không gắn với
              ai.
            </p>
          </Section>
        )}

        <Section title="Điều nghiên cứu này chưa chứng minh được">
          <ul className="max-w-prose list-disc space-y-2 pl-5 text-pretty">
            <li>
              Ảnh người nổi tiếng trải nhiều năm, khó hơn ảnh quét cùng học kỳ. Kết quả trong lớp có thể tốt hơn, nhưng
              phải đo mới biết.
            </li>
            <li>
              {vietnamese.suspect_labels} ảnh có vẻ gán nhầm tên đã bị loại. Nếu giữ lại, số bạn không được nhận ngay
              tăng từ {percent(review)} lên {percent(at(grid, classroom.uncleaned.refuse, high))}.
            </li>
            <li>Video quay sẵn hoặc khuôn mặt giả thời gian thực vẫn qua được bước quay đầu.</li>
            <li>Vị trí điện thoại có thể bị làm giả. Chỉ ảnh lớp mới phát hiện được người không có mặt.</li>
            <li>Bộ ảnh không ghi giới tính và tuổi, nên chưa kiểm tra được sai lệch giữa các nhóm.</li>
          </ul>
        </Section>

        <Section title="Tài liệu tham khảo">
          <ol className="max-w-prose list-decimal space-y-2 pl-5">
            {REFERENCES.map(([text, href]) => (
              <li key={href}>
                <a href={href} className="underline underline-offset-4 hover:text-primary">
                  {text}
                </a>
              </li>
            ))}
          </ol>
        </Section>
      </main>
    </>
  );
}

const REFERENCES = [
  [
    "Deng và cộng sự. ArcFace: Additive Angular Margin Loss for Deep Face Recognition. CVPR 2019",
    "https://arxiv.org/abs/1801.07698",
  ],
  [
    "Guo và cộng sự. Sample and Computation Redistribution for Efficient Face Detection (SCRFD). 2021",
    "https://arxiv.org/abs/2105.04714",
  ],
  [
    "Zhu và cộng sự. WebFace260M: A Benchmark Unveiling the Power of Million-Scale Deep Face Recognition. CVPR 2021",
    "https://arxiv.org/abs/2103.04098",
  ],
  ["Grother và cộng sự. FRVT Part 3: Demographic Effects. NISTIR 8280, 2019", "https://doi.org/10.6028/NIST.IR.8280"],
  [
    "Zhu và cộng sự. Face Alignment Across Large Poses: A 3D Solution (AFLW2000-3D). CVPR 2016",
    "https://arxiv.org/abs/1511.07212",
  ],
  [
    "Zhang và cộng sự. CelebA-Spoof: Large-Scale Face Anti-Spoofing Dataset with Rich Annotations. ECCV 2020",
    "https://arxiv.org/abs/2007.12342",
  ],
  [
    "Le và cộng sự. Deep Learning Based Attendance Check System At FPT University. ICIIT 2024",
    "https://doi.org/10.1145/3654522.3654584",
  ],
] as const;
