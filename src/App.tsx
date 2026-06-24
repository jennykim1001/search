/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  FileSpreadsheet,
  History,
  X,
  ExternalLink,
  Award,
  Calendar,
  User,
  AlertCircle,
  HelpCircle,
  TrendingUp,
  Download,
  CheckCircle,
  RotateCw
} from "lucide-react";
import * as XLSX from "xlsx";
import { BlogItem, SearchHistory } from "./types";

export default function App() {
  const [keyword, setKeyword] = useState<string>("");
  const [results, setResults] = useState<BlogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<SearchHistory[]>([]);
  const [showToast, setShowToast] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string>("");

  // 최초 렌더링 시 로컬스토리지에서 최근 검색 기록 불러오기
  useEffect(() => {
    const saved = localStorage.getItem("naver_blog_search_history");
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        // 무시
      }
    }
  }, []);

  // 토스트 팝업 헬퍼
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 3000);
  };

  // 실시간 네이버 블로그 검색 API 호출
  const handleSearch = async (targetKeyword: string) => {
    const trimmed = targetKeyword.trim();
    if (!trimmed) {
      triggerToast("검색어를 입력해 주세요!");
      return;
    }

    setLoading(true);
    setError(null);
    setKeyword(trimmed);

    try {
      const response = await fetch(`/api/search?keyword=${encodeURIComponent(trimmed)}`);
      const resData = await response.json();

      if (response.ok && resData.success) {
        setResults(resData.data);
        setHasSearched(true);
        
        // 검색 히스토리 추가 (중복 방지 및 최신화)
        setHistory((prevHistory) => {
          const filtered = prevHistory.filter(
            (item) => item.keyword.toLowerCase() !== trimmed.toLowerCase()
          );
          const newRecord: SearchHistory = {
            id: `hist-${Date.now()}`,
            keyword: trimmed,
            timestamp: new Date().toLocaleTimeString("ko-KR", {
              hour: "2-digit",
              minute: "2-digit"
            }),
            count: resData.count
          };
          const updated = [newRecord, ...filtered].slice(0, 8); // 최대 8개 유지
          localStorage.setItem("naver_blog_search_history", JSON.stringify(updated));
          return updated;
        });

        if (resData.count === 0) {
          triggerToast("검색 결과가 발견되지 않았습니다.");
        } else {
          triggerToast(`실시간 블로그 10개 수집 성공!`);
        }
      } else {
        throw new Error(resData.error || "검색 결과를 가져오는 데 실패했습니다.");
      }
    } catch (err: any) {
      setError(err.message || "네트워크 연결 중 내부 오류가 발생했습니다.");
      triggerToast("검색 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearch(keyword);
  };

  // 엑셀 저장 (클라이언트사이드 다운로드)
  const handleDownloadExcel = () => {
    if (results.length === 0) {
      triggerToast("내보낼 검색 결과가 없습니다.");
      return;
    }

    try {
      const safeKeyword = keyword.replace(/[^a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣 ]/g, "").trim() || "search";
      const filename = `naver_blog_${safeKeyword}.xlsx`;

      // 엑셀 데이터 매핑 (사용자지정 컬럼 구조)
      const excelRows = results.map((item, index) => ({
        "순위": `${index + 1}위`,
        "제목": item.title,
        "작성일": item.date,
        "블로그명(작성자)": item.author,
        "블로그 원본 링크": item.link,
        "내용 요약": item.desc
      }));

      // SheetJS 빌드 프로세스
      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "네이버 블로그 검색결과");

      // 열 너비 조정 헬퍼
      const colWidths = [
        { wch: 8 },  // 순위
        { wch: 45 }, // 제목
        { wch: 15 }, // 작성일
        { wch: 20 }, // 블로그명
        { wch: 35 }, // 원본 링크
        { wch: 60 }  // 내용 요약
      ];
      worksheet["!cols"] = colWidths;

      // 파일 다운로드 개시
      XLSX.writeFile(workbook, filename);
      triggerToast("엑셀 파일 다운로드 완료!");
    } catch (err: any) {
      console.error(err);
      triggerToast("엑셀 내보내기 중 문제가 발생했습니다.");
    }
  };

  // 개별 히스토리 삭제
  const handleDeleteHistory = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = history.filter((item) => item.id !== id);
    setHistory(updated);
    localStorage.setItem("naver_blog_search_history", JSON.stringify(updated));
  };

  // 타이틀 내 키워드 볼드 처리 / 하이라이팅
  const highlightText = (text: string, searchKey: string) => {
    if (!searchKey) return <span>{text}</span>;
    const parts = text.split(new RegExp(`(${searchKey})`, "gi"));
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === searchKey.toLowerCase() ? (
            <mark key={i} className="bg-emerald-100/80 text-emerald-800 font-semibold px-0.5 rounded">
              {part}
            </mark>
          ) : (
            part
          )
        )}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center py-8 px-4 sm:px-6 lg:px-8 font-sans">
      
      {/* 토스트 알림창 */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            id="notification-toast"
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed top-6 z-50 flex items-center gap-2 bg-slate-900 text-white px-5 py-3 rounded-full shadow-xl text-sm font-medium border border-slate-800"
          >
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="w-full max-w-4xl flex flex-col gap-6">
        
        {/* 헤더 & 브랜드 섹션 */}
        <header className="text-center flex flex-col items-center gap-2 mt-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="w-14 h-14 bg-emerald-500 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20"
          >
            <Search className="w-7 h-7 text-white" />
          </motion.div>
          
          <div className="mt-2 text-center">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight flex items-center justify-center gap-2">
              네이버 블로그 <span className="text-emerald-500">실시간 검색기</span>
            </h1>
            <p className="mt-1 text-slate-500 text-sm sm:text-base font-light">
              네이버 블로그 통합 검색 결과에서 최상위 10개 인기 포스팅을 실시간으로 수집하고 저장합니다.
            </p>
          </div>
        </header>

        {/* 메인 검색 구역 */}
        <section id="search-section" className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 flex flex-col gap-5">
          <form onSubmit={handleFormSubmit} className="relative flex items-center">
            <input
              id="keyword-search-input"
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="블로그 실시간 검색 키워드를 입력해 주세요 (예: 코딩캠프, 여행지추천, 펜더기타)..."
              disabled={loading}
              className="w-full pl-12 pr-32 py-4 bg-slate-50/80 focus:bg-white rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-slate-800 placeholder-slate-400 font-medium text-base shadow-inner"
            />
            <div className="absolute left-4 text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            
            <button
              id="search-submit-button"
              type="submit"
              disabled={loading}
              className="absolute right-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-300 text-white font-semibold rounded-lg text-sm transition-all shadow-md shadow-emerald-500/10 flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            >
              {loading ? (
                <>
                  <RotateCw className="w-4 h-4 animate-spin" />
                  <span>검색 중</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>실시간 검색</span>
                </>
              )}
            </button>
          </form>

          {/* 최근 검색 목록 */}
          {history.length > 0 && (
            <div className="flex flex-col gap-2 pt-2 border-t border-slate-50">
              <span className="text-xs font-semibold text-slate-400 flex items-center gap-1 uppercase tracking-wider">
                <History className="w-3.5 h-3.5" />
                최근 검색 기록
              </span>
              <div className="flex flex-wrap gap-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    id={`history-badge-${item.id}`}
                    onClick={() => handleSearch(item.keyword)}
                    className="flex items-center gap-1.5 bg-slate-50 hover:bg-emerald-50/80 border border-slate-100 hover:border-emerald-200 px-3 py-1.5 rounded-full cursor-pointer transition-all text-xs font-semibold text-slate-600 hover:text-emerald-700"
                  >
                    <span>{item.keyword}</span>
                    <span className="text-[10px] text-slate-400 font-normal">({item.timestamp})</span>
                    <button
                      id={`delete-history-btn-${item.id}`}
                      onClick={(e) => handleDeleteHistory(e, item.id)}
                      className="text-slate-400 hover:text-rose-500 rounded-full hover:bg-slate-100 p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 결과 프레젠테이션 & 액션 구역 */}
        <main className="flex flex-col gap-4">
          
          {loading ? (
            /* 로딩 스테이트 스켈레톤 */
            <div className="flex flex-col gap-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="bg-white rounded-xl p-5 border border-slate-100 animate-pulse flex flex-col gap-3">
                  <div className="flex justify-between items-center">
                    <div className="h-4 bg-slate-200 rounded w-16" />
                    <div className="h-4 bg-slate-200 rounded w-24" />
                  </div>
                  <div className="h-5 bg-slate-200 rounded w-3/4" />
                  <div className="h-4 bg-slate-200 rounded w-full" />
                  <div className="flex gap-4 mt-1">
                    <div className="h-3 bg-slate-200 rounded w-20" />
                    <div className="h-3 bg-slate-200 rounded w-32" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            /* 에러 경고창 */
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-rose-50 border border-rose-200 text-rose-800 p-6 rounded-2xl flex flex-col items-center justify-center text-center gap-3 shadow-sm"
            >
              <AlertCircle className="w-10 h-10 text-rose-500" />
              <div>
                <h3 className="font-bold text-lg">검색을 처리하는 중 오류가 발생했습니다</h3>
                <p className="text-sm mt-1 text-rose-600">{error}</p>
              </div>
              <button
                id="retry-search-button"
                onClick={() => handleSearch(keyword)}
                className="mt-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs px-4 py-2 rounded-lg transition-all"
              >
                검색 다시 시도
              </button>
            </motion.div>
          ) : results.length > 0 ? (
            /* 검색 완료: 리스트 및 엑셀 메이커 컨트롤 */
            <div className="flex flex-col gap-4">
              
              {/* 목록 대시보드 헤더 */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-100 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <div className="bg-emerald-50 p-2 rounded-lg">
                    <TrendingUp className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-800 flex items-center gap-1.5 text-sm sm:text-base">
                      &apos;<span className="text-emerald-600">{keyword}</span>&apos; 분석 결과
                    </h2>
                    <p className="text-xs text-slate-500">실시간 상위 10개의 검색 노출 순위 목록입니다</p>
                  </div>
                </div>

                <button
                  id="excel-download-action-btn"
                  onClick={handleDownloadExcel}
                  className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition-all shadow-md shadow-slate-900/10 flex items-center justify-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>엑셀(.xlsx) 파일 저장</span>
                </button>
              </div>

              {/* 검색 결과 목록 (1 ~ 10위 카드) */}
              <motion.div
                initial="hidden"
                animate="visible"
                variants={{
                  hidden: { opacity: 0 },
                  visible: {
                    opacity: 1,
                    transition: {
                      staggerChildren: 0.05
                    }
                  }
                }}
                className="flex flex-col gap-3.5"
              >
                {results.map((item, index) => {
                  const rank = index + 1;
                  return (
                    <motion.article
                      key={item.id}
                      id={`blog-card-${rank}`}
                      variants={{
                        hidden: { opacity: 0, y: 15 },
                        visible: { opacity: 1, y: 0 }
                      }}
                      className="bg-white rounded-xl border border-slate-100 hover:border-emerald-200 hover:shadow-md hover:shadow-emerald-500/[0.02] p-5 transition-all flex gap-4 relative group"
                    >
                      {/* 순위 마크 */}
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm select-none ${
                            rank <= 3
                              ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/10"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {rank <= 3 ? (
                            <div className="flex flex-col items-center leading-none">
                              <Award className="w-3.5 h-3.5" />
                              <span className="text-[10px] mt-0.5">{rank}</span>
                            </div>
                          ) : (
                            <span>{rank}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-bold uppercase mt-1.5 tracking-wider font-mono">
                          Rank
                        </div>
                      </div>

                      {/* 오른쪽 컨텐츠 본문 */}
                      <div className="flex-1 flex flex-col gap-2.5">
                        <div className="flex justify-between items-start gap-4">
                          <h3 className="font-bold text-base text-slate-800 leading-snug group-hover:text-emerald-600 transition-colors">
                            <a
                              id={`blog-title-link-${rank}`}
                              href={item.link}
                              target="_blank"
                              rel="noreferrer"
                              className="focus:outline-none"
                            >
                              {highlightText(item.title, keyword)}
                            </a>
                          </h3>
                          
                          <a
                            id={`external-icon-link-${rank}`}
                            href={item.link}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-slate-50 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 p-2 rounded-lg transition-all shadow-inner focus:outline-none focus:ring-2 focus:ring-emerald-500/30 shrink-0"
                            title="블로그 원문 바로 가기"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>

                        {/* 요약 내용 */}
                        {item.desc && (
                          <p className="text-sm text-slate-600 leading-relaxed font-light">
                            {highlightText(item.desc, keyword)}
                          </p>
                        )}

                        {/* 하단 메타 데이터 */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-50 text-xs font-semibold text-slate-500">
                          <span className="flex items-center gap-1 bg-slate-50 text-slate-600 px-2.5 py-1 rounded-md">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            <span>{item.author || "알 수 없음"}</span>
                          </span>

                          <span className="flex items-center gap-1 bg-slate-50 text-slate-600 px-2.5 py-1 rounded-md">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{item.date || "날짜 미표시"}</span>
                          </span>

                          <span className="ml-auto text-[11px] text-emerald-600 font-mono flex items-center gap-1">
                            <span>{item.link.includes("blog.naver.com") ? "Naver Blog" : "External Source"}</span>
                          </span>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>

              {/* 하단 안내 배너 */}
              <div className="bg-slate-100/50 rounded-xl p-4 border border-slate-200/50 flex gap-2.5 items-start text-xs text-slate-500">
                <HelpCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-bold text-slate-700">추출 방식 안내</span>
                  <p>본 실시간 정보는 네이버의 변경된 블로그 뷰어 패턴 및 UGC UI 템플릿(Fender ID: ugcItem)과 클래식 템플릿을 혼합 수집하여 최상위 10위를 가져옵니다.</p>
                </div>
              </div>

            </div>
          ) : hasSearched ? (
            /* 검색은 했으나 결과 없음 */
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-100 shadow-xs flex flex-col items-center justify-center gap-4">
              <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center text-slate-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-lg">검색 결과가 발견되지 않았습니다</h3>
                <p className="text-slate-500 text-sm mt-1 max-w-md">
                  &apos;<span className="text-emerald-600 font-semibold">{keyword}</span>&apos; 키워드에 상응하는 네이버 블로그 검색결과를 찾지 못했습니다. 키워드 철자를 변경하시거나 대중적인 키워드로 시도해보세요.
                </p>
              </div>
            </div>
          ) : (
            /* 검색 전 빈화면 (가이드 가이드라인 웰컴 영역) */
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-100 shadow-sm flex flex-col items-center gap-5"
            >
              <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500">
                <FileSpreadsheet className="w-8 h-8" />
              </div>
              <div className="flex flex-col gap-2 max-w-lg">
                <h2 className="font-extrabold text-xl text-slate-800">
                  키워드를 입력해 작업을 시작해 보세요!
                </h2>
                <p className="text-sm text-slate-500 leading-relaxed font-light">
                  원하는 트렌드, 브랜드명, 상품 키워드를 입력하시면 실시간으로 최고의 홍보 효과를 내는 네이버 블로그 인기 포스팅 상위 10개를 실시간 수집합니다. 정제된 결과는 클릭 한 번으로 미려한 엑셀(XLSX) 문서로 저장할 수 있습니다.
                </p>
              </div>

              {/* 추천 추천 키워드 태그 구역 */}
              <div className="flex flex-col items-center gap-2.5 pt-4 border-t border-slate-100 w-full max-w-md">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">추천 검색 영역</span>
                <div className="flex flex-wrap justify-center gap-2">
                  {["비즈니스 트렌드", "국내 여행지", "인공지능 개발", "맛집 탐방", "IT 기기 리뷰"].map((rec) => (
                    <button
                      key={rec}
                      id={`rec-btn-${rec.replace(" ", "")}`}
                      onClick={() => {
                        setKeyword(rec);
                        handleSearch(rec);
                      }}
                      className="bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 border border-slate-200/70 hover:border-emerald-200 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all focus:outline-none"
                    >
                      #{rec}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

        </main>

        <footer className="mt-8 text-center text-xs text-slate-400 flex flex-col gap-1">
          <p>© 2026 네이버 블로그 실시간 검색기 • Built in Google AI Studio</p>
          <p className="font-mono">Real-time Crawling Engine Powered by Express & Cheerio</p>
        </footer>
      </div>
    </div>
  );
}
