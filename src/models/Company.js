const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Company = sequelize.define(
    'Company',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      address: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      phone: {
        type: DataTypes.STRING(150),
        allowNull: true,
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: true,
        validate: {
          isEmail: true,
        },
      },
      status: {
        type: DataTypes.ENUM('active', 'inactive'),
        defaultValue: 'active',
        allowNull: false,
      },
      logo: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      currency: {
        type: DataTypes.ENUM('USD', 'SGD', 'THB', 'MMK'),
        defaultValue: 'USD',
        allowNull: false,
      },
      subscriptionEndDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      lastCustomerCodeSeq: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      lastSupplierCodeSeq: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      creditControlEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      expenseTrackerEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      callPlanEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      // IANA timezone name. Call Plan's "today" (plan dates, auto-close) is always computed
      // against this, never the server's own UTC clock.
      timezone: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: 'Asia/Yangon',
      },
    },
    {
      tableName: 'companies',
      timestamps: true,
    }
  );

  return Company;
};
