import cron from "node-cron";
import { Client, EmbedBuilder, TextChannel } from "discord.js";
import {
  getDAU,
  getTotalUsers,
  getPageStats,
  getEventCount,
} from "./mixpanel/queries";
import { daysAgo, formatDuration, EMBED_COLOR } from "./utils";

const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID ?? "";

async function sendDailyReport(client: Client): Promise<void> {
  const channel = client.channels.cache.get(CHANNEL_ID) as TextChannel | undefined;
  if (!channel) {
    console.error("일간 리포트: 채널을 찾을 수 없습니다.", CHANNEL_ID);
    return;
  }

  const yesterday = daysAgo(1);

  const [dau, total, mainStats, clubDetailStats, promotionListStats, promotionDetailStats, promotionCardClicked, applyButtonClicked, applySubmitted] = await Promise.all([
    getDAU(yesterday),
    getTotalUsers(),
    getPageStats("main", yesterday, yesterday),
    getPageStats("club_detail", yesterday, yesterday),
    getPageStats("promotion_list", yesterday, yesterday),
    getPageStats("promotion_detail", yesterday, yesterday),
    getEventCount("Promotion Card Clicked", yesterday, yesterday),
    getEventCount("Club Apply Button Clicked", yesterday, yesterday),
    getEventCount("Application Form Submitted", yesterday, yesterday),
  ]);

  const pad = (s: string, n: number) => s.padEnd(n, " ");
  const rpad = (s: string, n: number) => s.padStart(n, " ");

  const table = [
    "```",
    "항목              PV      순방문   평균 체류",
    "──────────────────────────────────────────",
    pad("🏠 메인", 16) + rpad(mainStats.pv.toLocaleString(), 7) + rpad(mainStats.unique.toLocaleString() + "명", 9) + rpad(formatDuration(mainStats.avgDuration), 10),
    pad("🏷 동아리 상세", 16) + rpad(clubDetailStats.pv.toLocaleString(), 7) + rpad(clubDetailStats.unique.toLocaleString() + "명", 9) + rpad(formatDuration(clubDetailStats.avgDuration), 10),
    pad("📣 홍보 목록", 16) + rpad(promotionListStats.pv.toLocaleString(), 7) + rpad(promotionListStats.unique.toLocaleString() + "명", 9) + rpad(formatDuration(promotionListStats.avgDuration), 10),
    pad("📄 홍보 상세", 16) + rpad(promotionDetailStats.pv.toLocaleString(), 7) + rpad(promotionDetailStats.unique.toLocaleString() + "명", 9) + rpad(formatDuration(promotionDetailStats.avgDuration), 10),
    "──────────────────────────────────────────",
    "📣 홍보 카드 클릭  " + promotionCardClicked.toLocaleString() + "회",
    "📝 지원 버튼 클릭  " + applyButtonClicked.toLocaleString() + "회   제출 " + applySubmitted.toLocaleString() + "건",
    "```",
  ].join("\n");

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("📊 모아동 일간 리포트")
    .setDescription(
      yesterday.toLocaleDateString("ko-KR", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }) + " 기준\n" +
      "👤 DAU **" + dau.toLocaleString() + "명**  ·  👥 누적 **" + total.toLocaleString() + "명**\n" +
      table
    )
    .setTimestamp();

  await channel.send({ embeds: [embed] });
  console.log("일간 리포트 전송 완료");
}

async function sendWeeklyReport(client: Client): Promise<void> {
  const channel = client.channels.cache.get(CHANNEL_ID) as TextChannel | undefined;
  if (!channel) {
    console.error("주간 리포트: 채널을 찾을 수 없습니다.", CHANNEL_ID);
    return;
  }

  const today = new Date();
  const sevenDaysAgo = daysAgo(7);

  const pages = ["main", "club_detail", "promotion_list", "promotion_detail", "subscriptions", "admin_statistics"];
  const [pageStats, promotionCardClicked, applyButtonClicked, applyCount] = await Promise.all([
    Promise.all(pages.map((p) => getPageStats(p, sevenDaysAgo, today))),
    getEventCount("Promotion Card Clicked", sevenDaysAgo, today),
    getEventCount("Club Apply Button Clicked", sevenDaysAgo, today),
    getEventCount("Application Form Submitted", sevenDaysAgo, today),
  ]);

  const pageLabels: Record<string, string> = {
    main: "🏠 메인",
    club_detail: "🏷 동아리 상세",
    promotion_list: "📣 홍보 목록",
    promotion_detail: "📄 홍보 상세",
    subscriptions: "🔔 구독 목록",
    admin_statistics: "📈 관리자 통계",
  };

  const pad = (s: string, n: number) => s.padEnd(n, " ");
  const rpad = (s: string, n: number) => s.padStart(n, " ");

  const rows = pages.map((page, i) => {
    const stats = pageStats[i];
    const label = pageLabels[page] ?? page;
    return (
      pad(label, 16) +
      rpad(stats.pv.toLocaleString(), 7) +
      rpad(stats.unique.toLocaleString() + "명", 9) +
      rpad(formatDuration(stats.avgDuration), 10)
    );
  });

  const table = [
    "```",
    "항목              PV      순방문   평균 체류",
    "──────────────────────────────────────────",
    ...rows,
    "──────────────────────────────────────────",
    "📣 홍보 카드 클릭  " + promotionCardClicked.toLocaleString() + "회",
    "📝 지원 버튼 클릭  " + applyButtonClicked.toLocaleString() + "회   제출 " + applyCount.toLocaleString() + "건",
    "```",
  ].join("\n");

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("📈 모아동 주간 리포트")
    .setDescription(
      sevenDaysAgo.toLocaleDateString("ko-KR") +
      " ~ " +
      today.toLocaleDateString("ko-KR") +
      " (최근 7일)\n" +
      table
    )
    .setTimestamp();

  await channel.send({ embeds: [embed] });
  console.log("주간 리포트 전송 완료");
}

export function startScheduler(client: Client): void {
  // 매일 KST 09:00 (UTC 00:00)
  cron.schedule("0 0 * * *", () => {
    console.log("일간 리포트 스케줄 실행");
    sendDailyReport(client).catch(console.error);
  });

  // 매주 월요일 KST 09:00 (UTC 00:00)
  cron.schedule("0 0 * * 1", () => {
    console.log("주간 리포트 스케줄 실행");
    sendWeeklyReport(client).catch(console.error);
  });

  console.log("스케줄러 등록 완료: 일간(매일 09:00 KST), 주간(매주 월요일 09:00 KST)");
}
