#!/bin/bash
# ============================================================
# 전체 시드 데이터 적용 스크립트
# 사용법: cd packages/backend && bash src/db/seed-all.sh
# ============================================================

set -e

DB_NAME="qbank-db"
DB_DIR="src/db"

echo "=========================================="
echo " qbank 시드 데이터 적용"
echo "=========================================="

# 1. 기존 로컬 DB 초기화
echo ""
echo "[1/4] 스키마 적용 (테이블 + 트리거 + 인덱스)..."
wrangler d1 execute $DB_NAME --local --file=$DB_DIR/schema.sql > /dev/null 2>&1
echo "  -> 완료"

# 2. 선생님 계정 (다른 테이블이 참조하므로 먼저)
echo ""
echo "[2/4] 선생님 계정 시드..."
wrangler d1 execute $DB_NAME --local --file=$DB_DIR/seed-teachers.sql > /dev/null 2>&1
echo "  -> 완료 (admin + teacher 3명)"

# 3. 단원 트리
echo ""
echo "[3/4] 수학1 단원 트리 시드..."
wrangler d1 execute $DB_NAME --local --file=$DB_DIR/seed-units-math1.sql > /dev/null 2>&1
echo "  -> 완료 (대3 + 중6 + 소16)"

# 4. 문제집 + 태그 + 문제 + 문제태그
echo ""
echo "[4/4] 문제집 + 문제 시드..."
wrangler d1 execute $DB_NAME --local --file=$DB_DIR/seed-questions-math1.sql > /dev/null 2>&1
echo "  -> 완료"

# 검증
echo ""
echo "=========================================="
echo " 검증"
echo "=========================================="

verify() {
  local label="$1"
  local sql="$2"
  echo ""
  echo "$label:"
  wrangler d1 execute $DB_NAME --local --command="$sql" 2>/dev/null | \
    sed -n '/^\[/,/^\]/p' | \
    node -e "const d=JSON.parse(require('fs').readFileSync('/dev/stdin','utf8'));d.forEach(r=>{if(r.results)r.results.forEach(row=>console.log('  ',JSON.stringify(row)))})" 2>/dev/null || echo "  (검증 실패)"
}

verify "선생님" "SELECT COUNT(*) as cnt FROM teachers;"
verify "단원" "SELECT level, COUNT(*) as cnt FROM units GROUP BY level ORDER BY level;"
verify "문제집" "SELECT title, total_questions FROM workbooks;"
verify "문제" "SELECT COUNT(*) as cnt FROM questions;"
verify "태그" "SELECT t.name, COUNT(qt.question_id) as cnt FROM tags t LEFT JOIN question_tags qt ON t.id=qt.tag_id GROUP BY t.id;"

echo ""
echo "=========================================="
echo " 시드 적용 완료!"
echo "=========================================="
