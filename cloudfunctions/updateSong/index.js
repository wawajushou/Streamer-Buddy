const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const { _id, song_name, vibe, broadcast_stage } = event;

  if (!_id) {
    return { success: false, error: '缺少歌曲ID' };
  }
  if (!song_name || !song_name.trim()) {
    return { success: false, error: '歌名不能为空' };
  }

  try {
    await db.collection('baseLibrary').doc(_id).update({
      data: {
        song_name: song_name.trim(),
        vibe: vibe || '',
        broadcast_stage: broadcast_stage || ''
      }
    });

    return { success: true };

  } catch (error) {
    console.error('更新歌曲失败:', error);
    return { success: false, error: error.message };
  }
};
