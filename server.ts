import express from "express";
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON 파싱 미들웨어
  app.use(express.json());

  // API 라우터 FIRST
  app.get("/api/search", async (req, res) => {
    const keyword = req.query.keyword as string;
    if (!keyword) {
      return res.status(400).json({ error: "검색 키워드를 입력해주세요." });
    }

    try {
      const encodedKeyword = encodeURIComponent(keyword);
      const url = `https://search.naver.com/search.naver?ssc=tab.blog.all&sm=tab_jum&query=${encodedKeyword}`;

      const headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        "Referer": "https://www.naver.com"
      };

      const response = await axios.get(url, { headers, timeout: 10000 });
      if (response.status !== 200) {
        return res.status(500).json({ error: `페이지 로드 실패 (응답 코드: ${response.status})` });
      }

      const html = response.data;
      const $ = cheerio.load(html);
      const blogItems: any[] = [];

      // 확실한 블로그/UGC 영역인 #main_pack 내부를 집중 타겟팅하여 주변 사이드바, 필터, 연관검색어, 광고 믹스 차단
      const mainPack = $("#main_pack");
      const targetArea = mainPack.length > 0 ? mainPack : $("body");

      // -------------------------------------------------------------
      // 패턴 1: 최신 'Fender' UI 대응 (data-template-id="ugcItem")
      // -------------------------------------------------------------
      const fenderItems = targetArea.find('[data-template-id="ugcItem"]');
      
      if (fenderItems.length > 0) {
        fenderItems.each((_, el) => {
          try {
            const item = $(el);

            // 광고 아이템 원천 차단
            if (
              item.find(".api_ad_badge, .ad_badge, .txt_ad, .sp_ad").length > 0 ||
              item.attr("class")?.includes("ad") ||
              item.attr("class")?.includes("promo")
            ) {
              return;
            }

            // 1) 제목 span 추출 (파이썬 코드 기조 반영)
            let titleSpan: any = null;
            item.find("span").each((_, spanEl) => {
              const className = $(spanEl).attr("class") || "";
              if (
                className.includes("headline") ||
                className.includes("title-text") ||
                className.includes("sds-comps-text-type-headline")
              ) {
                titleSpan = $(spanEl);
                return false; // break
              }
            });

            const title = titleSpan ? titleSpan.text().trim() : "";

            // 2) 원본 링크 추출 (수정된 핵심 파이썬 로직 완벽 연동)
            let link = "";
            if (titleSpan) {
              // 제목을 감싸고 있는 상위 a 태그를 직접 찾습니다.
              const parentA = titleSpan.closest("a");
              if (parentA.length && parentA.attr("href")) {
                link = parentA.attr("href") || "";
              }
            }

            // 만약 부모 a 태그 매핑이 실패한 경우 백업 탐색
            if (!link) {
              const aTags = item.find("a");
              aTags.each((_, aEl) => {
                const href = $(aEl).attr("href") || "";
                if (
                  href &&
                  (href.includes("blog.naver.com") ||
                    href.includes("tistory.com") ||
                    href.includes("post.naver.com"))
                ) {
                  link = href;
                  return false; // break
                }
              });

              if (!link) {
                const firstA = item.find("a[href]").first();
                if (firstA.length) {
                  link = firstA.attr("href") || "";
                }
              }
            }

            // 3) 요약 내용 span 추출
            let descSpan: any = null;
            item.find("span").each((_, spanEl) => {
              const className = $(spanEl).attr("class") || "";
              if (
                className.includes("body") ||
                className.includes("ellipsis") ||
                className.includes("sds-comps-text-type-body")
              ) {
                descSpan = $(spanEl);
                return false; // break
              }
            });
            const desc = descSpan ? descSpan.text().trim() : "";

            // 4) 작성일 span 추출
            let dateSpan: any = null;
            item.find("span").each((_, spanEl) => {
              const className = $(spanEl).attr("class") || "";
              if (className.includes("subtext") || className.includes("date")) {
                dateSpan = $(spanEl);
                return false; // break
              }
            });
            const date = dateSpan ? dateSpan.text().trim() : "";

            // 5) 블로그명 (작성자) 추출
            let authorSpan: any = null;
            item.find("*").each((_, childEl) => {
              const className = $(childEl).attr("class") || "";
              if (
                className.includes("profile-info-title-text") ||
                className.includes("writer") ||
                className.includes("sds-comps-text-weight-sm")
              ) {
                authorSpan = $(childEl);
                return false; // break
              }
            });
            const author = authorSpan ? authorSpan.text().trim() : "";

            if (title && link) {
              blogItems.push({
                title,
                link,
                desc,
                date,
                author
              });
            }
          } catch (e) {
            // 패스
          }
        });
      }

      // -------------------------------------------------------------
      // 패턴 2: 기존 클래식 UI 및 .view_wrap 대응 (Fallback용)
      // -------------------------------------------------------------
      if (blogItems.length < 10) {
        // .view_wrap 셀렉터 추가 및 최적화
        let classicItems = targetArea.find(".view_wrap");
        if (classicItems.length === 0) {
          classicItems = targetArea.find("li.bx");
        }
        if (classicItems.length === 0) {
          classicItems = targetArea.find("div.api_sub_bx");
        }

        classicItems.each((_, el) => {
          try {
            const item = $(el);

            // 광고 아이템 원천 차단
            if (
              item.find(".api_ad_badge, .ad_badge, .txt_ad, .sp_ad").length > 0 ||
              item.attr("class")?.includes("ad")
            ) {
              return;
            }

            // title_link
            let titleLink = item.find("a.title_link").first();
            if (titleLink.length === 0) {
              titleLink = item.find("a.api_txt_lines.total_tit").first();
            }
            if (titleLink.length === 0) {
              item.find("a").each((_, aEl) => {
                const className = $(aEl).attr("class") || "";
                if (className.includes("title")) {
                  titleLink = $(aEl);
                  return false; // break
                }
              });
            }

            if (!titleLink || titleLink.length === 0) return;

            const title = titleLink.text().trim();
            const link = titleLink.attr("href") || "";

            // 유효하지 않은 링크인 경우 건너뜀
            if (
              !link ||
              link.includes("search.naver.com") ||
              link.includes("nid.naver.com") ||
              link.startsWith("/")
            ) {
              return;
            }

            // desc_tag
            let descTag = item.find("div.dsc_link").first();
            if (descTag.length === 0) {
              descTag = item.find("div.api_txt_lines.dsc_txt").first();
            }
            if (descTag.length === 0) {
              descTag = item.find("a.dsc_link").first();
            }
            const desc = descTag.length ? descTag.text().trim() : "";

            // date_tag
            let dateTag = item.find("span.sub").first();
            if (dateTag.length === 0) {
              dateTag = item.find("span.sub_time").first();
            }
            if (dateTag.length === 0) {
              dateTag = item.find(".sub_txt").first();
            }
            const date = dateTag.length ? dateTag.text().trim() : "";

            // author_tag
            let authorTag = item.find("a.name").first();
            if (authorTag.length === 0) {
              authorTag = item.find("a.sub_txt").first();
            }
            const author = authorTag.length ? authorTag.text().trim() : "";

            // 중복 및 무효값 필터링 후 추가
            if (link && !blogItems.some(x => x.link === link)) {
              blogItems.push({
                title,
                link,
                desc,
                date,
                author
              });
            }
          } catch (e) {
            // 패스
          }
        });
      }

      // 상위 10개 자르기 및 고유 ID 할당
      const result = blogItems.slice(0, 10).map((item, index) => ({
        id: `blog-${index}-${Date.now()}`,
        ...item
      }));

      return res.json({ success: true, count: result.length, keyword, data: result });
    } catch (error: any) {
      console.error("크롤링 오류:", error);
      return res.status(500).json({ error: "실시간 네이버 블로그 검색 결과를 가져오는 중 오류가 발생했습니다.", details: error.message });
    }
  });

  // Vite 미들웨어 및 정적 리소스 설정 (가이드 준수)
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
