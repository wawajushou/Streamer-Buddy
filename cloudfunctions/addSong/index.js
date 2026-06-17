const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

// 标准化歌名：去掉括号内容和空格
function normalize(name) {
  return name.replace(/（.*?）/g, '').replace(/\(.*?\)/g, '').trim();
}

exports.main = async (event, context) => {
  const { song_name, vibe, broadcast_stage } = event;

  if (!song_name || !song_name.trim()) {
    return { success: false, error: '歌名不能为空' };
  }

  const trimmedName = song_name.trim();
  const normalizedName = normalize(trimmedName);

  try {
    // 查重：获取所有歌曲，逐个比较标准化后的歌名
    let skip = 0;
    let exists = false;
    const batchSize = 100;

    while (true) {
      const res = await db.collection('baseLibrary').skip(skip).limit(batchSize).get();
      for (const doc of res.data) {
        if (normalize(doc.song_name) === normalizedName) {
          exists = true;
          break;
        }
      }
      if (exists || res.data.length < batchSize) break;
      skip += batchSize;
    }

    if (exists) {
      return { success: false, error: '歌曲已存在' };
    }

    // 添加歌曲
    const result = await db.collection('baseLibrary').add({
      data: {
        song_name: trimmedName,
        vibe: vibe || '',
        broadcast_stage: broadcast_stage || ''
      }
    });

    return { success: true, id: result._id };

  } catch (error) {
    console.error('添加歌曲失败:', error);
    return { success: false, error: error.message };
  }
};
