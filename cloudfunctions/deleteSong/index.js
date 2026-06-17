const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const { _id } = event;

  if (!_id) {
    return { success: false, error: '缺少歌曲ID' };
  }

  try {
    await db.collection('baseLibrary').doc(_id).remove();
    return { success: true };

  } catch (error) {
    console.error('删除歌曲失败:', error);
    return { success: false, error: error.message };
  }
};
