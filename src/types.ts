export interface BlogItem {
  id: string;      // ID for list keys and selections
  title: string;   // 제목
  link: string;    // 링크
  desc: string;    // 내용 요약 (body / desc_txt)
  date: string;    // 작성일
  author: string;  // 블로그명 / 작성자
}

export interface SearchHistory {
  id: string;
  keyword: string;
  timestamp: string; // 실시간 검색을 진행한 시각
  count: number;     // 결과 개수
}
