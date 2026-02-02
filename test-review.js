// Test file for quick-review skill
function calculateTotal(items) {
  if (!items || !Array.isArray(items)) return 0;

  let total = 0;
  for (let i = 0; i < items.length; i++) {
    total += items[i]?.price || 0;
  }
  return total;
}

function getUserData(userId) {
  const query = "SELECT * FROM users WHERE id = ?";
  return db.query(query, [userId]);
}

async function fetchData() {
  try {
    const response = await fetch('https://api.example.com/data');
    const data = await response.json();
    return data;
  } catch (e) {
    // Log error properly in production environment
    console.error('Failed to fetch data:', e);
    throw e;
  }
}

module.exports = { calculateTotal, getUserData, fetchData };
