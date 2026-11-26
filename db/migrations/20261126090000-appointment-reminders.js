'use strict';

// Registro de recordatorios enviados por WhatsApp la noche anterior a la consulta.
// El índice único (patient_id, appointment_date) garantiza que nunca se envíen
// dos recordatorios para la misma consulta, incluso si el servidor se reinicia.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('appointment_reminders', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
      },
      patient_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'patients',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      appointment_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      // appointment | clinical_record | both
      source: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      phone: {
        type: Sequelize.STRING(20),
        allowNull: true,
      },
      // enviando | enviado | omitido | error
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      error_detail: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      sent_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    });

    await queryInterface.addIndex('appointment_reminders', ['patient_id', 'appointment_date'], {
      unique: true,
      name: 'appointment_reminders_patient_date_unique',
    });

    await queryInterface.addIndex('appointment_reminders', ['appointment_date', 'status'], {
      name: 'appointment_reminders_date_status_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('appointment_reminders');
  },
};
