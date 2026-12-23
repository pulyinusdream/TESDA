window.airconScheduleUser = {
    renderForm() {
        return window.airconScheduleShared.render('user');
    },

    save() {
        window.airconScheduleShared.save();
        alert('Success! The aircon maintenance schedule has been submitted.');
    }
};
