import {
  Client,
  Message,
  EmbedBuilder,
  TextChannel,
} from "discord.js";
import {
  getDAU,
  getTotalUsers,
  getPageStats,
  getEventCount,
} from "../mixpanel/queries";
import { daysAgo, formatDuration, EMBED_COLOR } from "../utils";

const EVENT_LIST = `\`\`\`
📌 조회 가능한 이벤트 목록

[ 사용자 행동 ]
Category Button Clicked     메인 카테고리 버튼 클릭
Search Executed             검색 실행
Club Card Clicked           동아리 카드 클릭
Club Apply Button Clicked   지원하기 버튼 클릭
Application Form Submitted  지원서 제출
Club Subscription Toggled   동아리 구독 토글
Share Button Clicked        공유 버튼 클릭
SNS Link Button Clicked     동아리 SNS 링크 클릭
Banner Clicked              메인 배너 클릭
App Download Banner Clicked 앱 다운로드 배너 클릭
Feedback Submitted          우체통 피드백 제출
Satisfaction Answered       만족도 응답

[ 홍보 ]
Promotion Card Clicked      홍보 카드 클릭
Promotion Club CTA Clicked  홍보 → 동아리 보러가기 클릭

[ 런너 게임 ]
Runner Game Started         게임 시작
Runner Game Over            게임 오버
Runner Best Score Achieved  최고 기록 경신
Runner Score Saved          점수 저장 성공

[ 페이지뷰 (Page Viewed) ]
page_name: main             메인
page_name: club_detail      동아리 상세
page_name: promotion_list   홍보 목록
page_name: promotion_detail 홍보 상세
page_name: subscriptions    구독 목록
page_name: introduce        모아동 소개
page_name: runner_game      런너 게임
page_name: admin_statistics 관리자 통계
\`\`\``;

function eventListEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("📋 모아동 추적 이벤트 목록")
    .setDescription(EVENT_LIST);
}

function helpEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle("📖 모아동 봇 사용법")
    .setDescription("@멘션 후 아래 키워드를 입력하세요")
    .addFields(
      { name: "오늘 / 신규", value: "오늘 DAU 조회", inline: true },
      { name: "어제", value: "어제 DAU 조회", inline: true },
      { name: "누적 / 전체", value: "전체 사용자 수 조회", inline: true },
      { name: "메인 / main", value: "메인 페이지 7일 통계", inline: true },
      { name: "동아리 상세", value: "동아리 상세 페이지 7일 통계", inline: true },
      { name: "홍보", value: "홍보 페이지 7일 통계", inline: true },
      { name: "지원 / 지원서", value: "지원 현황 (7일)", inline: true },
      { name: "런너 / 게임", value: "런너 게임 현황 (7일)", inline: true },
      { name: "이벤트 목록", value: "추적 중인 전체 이벤트 보기", inline: true },
    );
}

export function registerMentionHandler(client: Client): void {
  client.on("messageCreate", async (message: Message) => {
    if (message.author.bot) return;
    if (!message.mentions.has(client.user!)) return;

    const content = message.content.toLowerCase();
    const today = new Date();
    const yesterday = daysAgo(1);
    const sevenDaysAgo = daysAgo(7);

    try {
      let embed: EmbedBuilder;

      if (content.includes("신규") || content.includes("오늘")) {
        const dau = await getDAU(today);
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("👤 오늘 DAU")
          .setDescription("오늘 활성 사용자: **" + dau.toLocaleString() + "명**")
          .setTimestamp();
      } else if (content.includes("어제")) {
        const dau = await getDAU(yesterday);
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("👤 어제 DAU")
          .setDescription("어제 활성 사용자: **" + dau.toLocaleString() + "명**")
          .setTimestamp();
      } else if (content.includes("누적") || content.includes("전체")) {
        const total = await getTotalUsers();
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("👥 누적 사용자")
          .setDescription("전체 사용자 수: **" + total.toLocaleString() + "명**")
          .setTimestamp();
      } else if (content.includes("메인") || content.includes("main")) {
        const stats = await getPageStats("main", sevenDaysAgo, today);
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("🏠 메인 페이지 통계 (최근 7일)")
          .addFields(
            {
              name: "총 페이지뷰",
              value: stats.pv.toLocaleString() + "회",
              inline: true,
            },
            {
              name: "순 방문자",
              value: stats.unique.toLocaleString() + "명",
              inline: true,
            },
            {
              name: "평균 체류시간",
              value: formatDuration(stats.avgDuration),
              inline: true,
            }
          )
          .setTimestamp();
      } else if (
        content.includes("동아리 상세") ||
        content.includes("club_detail")
      ) {
        const stats = await getPageStats("club_detail", sevenDaysAgo, today);
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("🏷️ 동아리 상세 페이지 통계 (최근 7일)")
          .addFields(
            {
              name: "총 페이지뷰",
              value: stats.pv.toLocaleString() + "회",
              inline: true,
            },
            {
              name: "순 방문자",
              value: stats.unique.toLocaleString() + "명",
              inline: true,
            },
            {
              name: "평균 체류시간",
              value: formatDuration(stats.avgDuration),
              inline: true,
            }
          )
          .setTimestamp();
      } else if (content.includes("지원서") || content.includes("지원")) {
        const count = await getEventCount(
          "Application Form Submitted",
          sevenDaysAgo,
          today
        );
        const clicked = await getEventCount(
          "Club Apply Button Clicked",
          sevenDaysAgo,
          today
        );
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("📝 지원 현황 (최근 7일)")
          .addFields(
            { name: "지원 버튼 클릭", value: clicked.toLocaleString() + "회", inline: true },
            { name: "지원서 제출", value: count.toLocaleString() + "건", inline: true }
          )
          .setTimestamp();
      } else if (content.includes("홍보")) {
        const [listStats, detailStats, cardClicked] = await Promise.all([
          getPageStats("promotion_list", sevenDaysAgo, today),
          getPageStats("promotion_detail", sevenDaysAgo, today),
          getEventCount("Promotion Card Clicked", sevenDaysAgo, today),
        ]);
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("📣 홍보 통계 (최근 7일)")
          .addFields(
            { name: "홍보 목록 PV", value: listStats.pv.toLocaleString() + "회", inline: true },
            { name: "홍보 목록 순방문", value: listStats.unique.toLocaleString() + "명", inline: true },
            { name: "평균 체류", value: formatDuration(listStats.avgDuration), inline: true },
            { name: "홍보 상세 PV", value: detailStats.pv.toLocaleString() + "회", inline: true },
            { name: "홍보 상세 순방문", value: detailStats.unique.toLocaleString() + "명", inline: true },
            { name: "카드 클릭", value: cardClicked.toLocaleString() + "회", inline: true },
          )
          .setTimestamp();
      } else if (content.includes("런너") || content.includes("게임")) {
        const [started, gameover, bestScore] = await Promise.all([
          getEventCount("Runner Game Started", sevenDaysAgo, today),
          getEventCount("Runner Game Over", sevenDaysAgo, today),
          getEventCount("Runner Best Score Achieved", sevenDaysAgo, today),
        ]);
        embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle("🎮 런너 게임 현황 (최근 7일)")
          .addFields(
            { name: "게임 시작", value: started.toLocaleString() + "회", inline: true },
            { name: "게임 오버", value: gameover.toLocaleString() + "회", inline: true },
            { name: "최고 기록 경신", value: bestScore.toLocaleString() + "회", inline: true },
          )
          .setTimestamp();
      } else if (content.includes("이벤트")) {
        embed = eventListEmbed();
      } else {
        embed = helpEmbed();
      }

      await (message.channel as TextChannel).send({ embeds: [embed] });
    } catch (err) {
      console.error("멘션 핸들러 오류:", err);
      await (message.channel as TextChannel).send(
        "❌ 데이터를 가져오는 중 오류가 발생했습니다."
      );
    }
  });
}
