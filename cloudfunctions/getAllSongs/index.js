const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  try {
    // 先获取总数
    const countRes = await db.collection('baseLibrary').count();
    const total = countRes.total;
    console.log('Total records:', total);

    // 分批获取所有数据（云函数单次最多100条）
    const allSongs = [];
    const batchSize = 100;
    
    for (let i = 0; i < total; i += batchSize) {
      const res = await db.collection('baseLibrary')
        .skip(i)
        .limit(batchSize)
        .get();
      allSongs.push(...res.data);
    }

    console.log('Fetched songs:', allSongs.length);

    return {
      success: true,
      data: allSongs
    };

  } catch (error) {
    console.error('获取曲库失败:', error);
    return {
      success: false,
      error: error.message,
      data: []
    };
  }
};
