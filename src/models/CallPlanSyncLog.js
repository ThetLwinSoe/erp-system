const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const CallPlanSyncLog = sequelize.define(
    'CallPlanSyncLog',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      companyId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'companies',
          key: 'id',
        },
      },
      // The mobile app's idempotency key for one offline action - replaying the same action
      // (because the device never saw the first response) is detected by this column.
      clientUuid: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
      },
      actionType: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      visitId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
          model: 'call_plan_visits',
          key: 'id',
        },
      },
      resultJson: {
        type: DataTypes.JSONB,
        allowNull: false,
      },
    },
    {
      tableName: 'call_plan_sync_log',
      timestamps: true,
      updatedAt: false,
    }
  );

  return CallPlanSyncLog;
};
