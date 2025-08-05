#!/bin/bash

echo "🧹 임베딩 모델 캐시 정리 중..."

# 캐시 디렉토리 경로
CACHE_DIR="./.cache/models"

if [ -d "$CACHE_DIR" ]; then
    echo "📁 캐시 디렉토리 발견: $CACHE_DIR"
    
    # 캐시 디렉토리 내용 표시
    echo "📊 캐시 내용:"
    ls -la "$CACHE_DIR"
    
    # 캐시 삭제
    rm -rf "$CACHE_DIR"
    echo "✅ 캐시 디렉토리 삭제 완료"
else
    echo "ℹ️  캐시 디렉토리가 존재하지 않습니다"
fi

echo "🎉 캐시 정리 완료!"