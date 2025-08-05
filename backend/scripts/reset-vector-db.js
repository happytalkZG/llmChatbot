import milvusConnection from '../src/config/milvus.js';
import { initializeCollection } from '../src/utils/vectorUtils.js';
import dotenv from 'dotenv';

dotenv.config();

async function resetVectorDB() {
  try {
    console.log('🔄 벡터 DB 리셋 시작...');
    
    // Milvus 연결
    await milvusConnection.connect();
    
    if (!milvusConnection.isConnected) {
      console.error('❌ Milvus 연결 실패');
      return;
    }
    
    const collectionName = process.env.VECTOR_COLLECTION_NAME || 'embeddings';
    const dimension = parseInt(process.env.VECTOR_DIMENSION) || 384;
    
    console.log(`📊 설정된 컬렉션: ${collectionName}`);
    console.log(`📏 설정된 차원: ${dimension}`);
    
    // 기존 컬렉션 확인
    const hasCollection = await milvusConnection.client.hasCollection({
      collection_name: collectionName,
    });
    
    if (hasCollection.value) {
      console.log(`🗑️ 기존 컬렉션 '${collectionName}' 삭제 중...`);
      await milvusConnection.dropCollection(collectionName);
    }
    
    // 새 컬렉션 생성
    console.log(`✨ 새 컬렉션 '${collectionName}' (${dimension}차원) 생성 중...`);
    await initializeCollection(collectionName, dimension);
    
    console.log('✅ 벡터 DB 리셋 완료!');
    
    // 연결 종료
    await milvusConnection.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ 벡터 DB 리셋 실패:', error);
    process.exit(1);
  }
}

resetVectorDB();